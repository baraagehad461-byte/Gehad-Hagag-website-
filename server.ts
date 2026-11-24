import 'dotenv/config';
import express, { Request, Response } from 'express';
import compression from 'compression';
import { createServer as createViteServer } from 'vite';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { matchesArabicSearch } from './src/lib/arabic-utils.ts';
import { sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { createPdfPreviewTicket, isValidPdfPreviewTicket } from './src/lib/pdf-tickets.ts';
import {
  AuthRequest,
  requireAuth,
  requireRoles,
} from './src/middleware/auth.ts';
import {
  getCachedPublicBootstrapData,
  getPublicBootstrapSnapshot,
  invalidatePublicBootstrapCache,
  weakEtag,
} from './src/lib/public-cache.ts';
import {
  bulkUpdateBooks,
  deleteArticleRecord,
  deleteNewsletterSubscriber,
  deleteSeriesRecord,
  exportDatabaseBackupJson,
  getAdminCompleteData,
  getAnalyticsReport,
  getBookById,
  getBookFileById,
  getPublicBookBySlug,
  getPublicBookSearchDescriptions,
  listNewsletterSubscribers,
  manageAdminInvitation,
  mergeOrDeleteCategory,
  recordAnalyticsEvent,
  recordUploadedFile,
  resolvePublicSlugRedirect,
  saveArticleRecord,
  saveBookRecord,
  saveCategoryRecord,
  saveSeriesRecord,
  softDeleteOrRestoreBook,
  subscribeToNewsletter,
  updateAdminUserStatus,
  updateAuthorProfileRecord,
  updateNewsletterSubscriberStatus,
  updateSiteSettingsRecord,
} from './src/db/repository.ts';

const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_ROOT || 'uploads');
const COVERS_DIR = path.join(UPLOAD_ROOT, 'covers');
const PDFS_DIR = path.join(UPLOAD_ROOT, 'pdfs');
const ARCHIVE_DIR = path.join(UPLOAD_ROOT, 'archive');

for (const dir of [UPLOAD_ROOT, COVERS_DIR, PDFS_DIR, ARCHIVE_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadType = String(req.body.uploadType || 'cover');
    if (uploadType === 'pdf' || file.mimetype === 'application/pdf') {
      cb(null, PDFS_DIR);
    } else if (uploadType === 'archive') {
      cb(null, ARCHIVE_DIR);
    } else {
      cb(null, COVERS_DIR);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || (file.mimetype === 'application/pdf' ? '.pdf' : '.jpg');
    const safeExt = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.bin';
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

async function matchesUploadSignature(file: Express.Multer.File): Promise<boolean> {
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header);
    switch (file.mimetype) {
      case 'application/pdf': return bytesRead >= 5 && header.subarray(0, 5).toString('ascii') === '%PDF-';
      case 'image/jpeg': return bytesRead >= 3 && header.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
      case 'image/png': return bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
      case 'image/webp': return bytesRead >= 12 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP';
      default: return false;
    }
  } finally {
    await handle.close();
  }
}

const upload = multer({
  storage,
  limits: {
    fileSize: 80 * 1024 * 1024, // 80 MB max for large Arabic PDF books
  },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('نوع الملف غير مدعوم. يُسمح فقط بملفات PDF والصور (JPG, PNG, WEBP).'));
    }
  },
});

const COMPRESSIBLE_CONTENT_TYPES = [
  'application/json',
  'application/javascript',
  'application/xml',
  'application/rss+xml',
  'application/atom+xml',
  'application/manifest+json',
  'image/svg+xml',
  'text/',
];

/**
 * Compression policy:
 * - Compress text/JSON/XML/JS/CSS/SVG payloads (the public bootstrap is the
 *   biggest win: it is served to every visitor).
 * - Never touch PDFs — neither the inline reader stream nor the download
 *   stream — and never touch already-compressed binary assets.
 */
function shouldCompressResponse(req: Request, res: Response): boolean {
  if (/^\/api\/books\/[^/]+\/(read-pdf|download-pdf)\/?$/.test(req.path)) {
    return false;
  }
  const contentType = String(res.getHeader('Content-Type') || '').toLowerCase();
  if (!contentType) return false;
  if (contentType.includes('application/pdf')) return false;
  if (String(res.getHeader('Cache-Control') || '').includes('no-transform')) return false;
  return COMPRESSIBLE_CONTENT_TYPES.some((type) => contentType.startsWith(type));
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  const production = process.env.NODE_ENV === 'production';
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean)
  );
  if (production) {
    for (const name of ['APP_URL', 'FIREBASE_PROJECT_ID', 'INITIAL_SUPER_ADMIN_EMAIL']) {
      if (!process.env[name]?.trim()) throw new Error(`${name} is required in production.`);
    }
    if (allowedOrigins.size === 0) throw new Error('ALLOWED_ORIGINS is required in production.');
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Firebase emulation is disabled in production.');
    for (const origin of [process.env.APP_URL!, ...allowedOrigins]) {
      const url = new URL(origin);
      if (url.protocol !== 'https:' || url.origin !== origin) {
        throw new Error('APP_URL and ALLOWED_ORIGINS must contain HTTPS origins without trailing slashes.');
      }
    }
  }

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use('/api', (req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Range');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Disposition, ETag');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
    if (req.path.startsWith('/admin/') || req.path.startsWith('/auth/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.get('/healthz', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await db.execute(sql`SELECT 1`);
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.use(compression({ threshold: 1024, filter: shouldCompressResponse }));
  app.use(express.json({ limit: '10mb' }));

  // Central public-cache invalidation: every successful admin mutation (books,
  // categories, series, settings, author profile, articles, CSV imports, bulk
  // operations, soft-delete/restore, and their related rows) drops the cached
  // public bootstrap immediately.
  app.use('/api/admin', (req: Request, res: Response, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          invalidatePublicBootstrapCache();
        }
      });
    }
    next();
  });

  // Serve public cover images and portraits with safe caching headers
  app.use(
    '/uploads/covers',
    express.static(COVERS_DIR, {
      maxAge: '7d',
      fallthrough: false,
    })
  );
  app.get('/uploads/archive/:filename', async (req, res, next) => {
    try {
      const url = `/uploads/archive/${req.params.filename}`;
      const { settings, articles } = await getCachedPublicBootstrapData();
      if (!settings?.archivePublicEnabled || !articles.some(
        (article) => article.scannedImageUrl === url || article.pdfUrl === url
      )) return res.sendStatus(404);
      res.sendFile(req.params.filename, {
        root: ARCHIVE_DIR,
        dotfiles: 'deny',
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch (error) {
      next(error);
    }
  });

  // Dynamic robots.txt
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const content = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api/',
      `Sitemap: ${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
    ].join('\n');
    res.type('text/plain').send(content);
  });

  // Dynamic XML Sitemap for Google Search indexing
  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    try {
      const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(
        /\/$/,
        ''
      );
      const data = await getCachedPublicBootstrapData();

      const urls: Array<{ loc: string; priority: string }> = [
        { loc: `${baseUrl}/`, priority: '1.0' },
        { loc: `${baseUrl}/books`, priority: '0.9' },
        { loc: `${baseUrl}/series`, priority: '0.8' },
        { loc: `${baseUrl}/about`, priority: '0.8' },
        { loc: `${baseUrl}/contact`, priority: '0.6' },
      ];

      for (const b of data.books) {
        urls.push({
          loc: `${baseUrl}/book/${encodeURIComponent(b.slug)}`,
          priority: '0.9',
        });
      }
      for (const c of data.categories) {
        urls.push({
          loc: `${baseUrl}/category/${encodeURIComponent(c.slug)}`,
          priority: '0.7',
        });
      }
      for (const s of data.series) {
        urls.push({
          loc: `${baseUrl}/series/${encodeURIComponent(s.slug)}`,
          priority: '0.8',
        });
      }

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('ETag', weakEtag(xml));
      res.header('Content-Type', 'application/xml; charset=utf-8').send(xml);
    } catch (error) {
      console.error('Failed to generate sitemap:', error);
      res.status(500).send('Error generating sitemap');
    }
  });

  // Public bootstrap endpoint (cached 60 s, coalesced, invalidated on admin writes)
  app.get('/api/public/bootstrap', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getPublicBootstrapSnapshot();
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('ETag', snapshot.etag);
      res.type('application/json; charset=utf-8').send(snapshot.json);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'تعذر تحميل بيانات الموقع.' });
    }
  });

  app.get('/api/public/books', async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) return res.status(400).json({ error: 'أدخل نص البحث.' });

    try {
      const [{ books }, descriptions] = await Promise.all([
        getCachedPublicBootstrapData(),
        getPublicBookSearchDescriptions(),
      ]);
      const byId = new Map(descriptions.map(({ id, description }) => [id, description]));
      const bookIds = books
        .filter((book) => byId.has(book.id) && matchesArabicSearch(query, [
          book.title,
          book.subtitle,
          book.shortDescription,
          byId.get(book.id),
          book.keywords,
          book.publisher,
          book.publicationYear,
          ...book.categories.map((category) => category.name),
          ...book.seriesLinks.map((series) => series.seriesTitle),
        ]))
        .map((book) => book.id);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ bookIds });
    } catch (error) {
      console.error('Failed to search public books:', error);
      res.status(500).json({ error: 'تعذر البحث في الكتب.' });
    }
  });

  // Public book detail: full description on demand (the bootstrap omits it).
  app.get('/api/public/books/:slug', async (req: Request, res: Response) => {
    try {
      const slug = String(req.params.slug || '').trim();
      if (!slug) {
        return res.status(400).json({ error: 'معرف الكتاب غير صالح.' });
      }
      const book = await getPublicBookBySlug(slug);
      if (!book) {
        return res.status(404).json({ error: 'الكتاب غير موجود أو غير متاح للعرض.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ book });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'تعذر تحميل تفاصيل الكتاب.' });
    }
  });

  // Public slug redirect resolution
  app.get('/api/public/redirect', async (req: Request, res: Response) => {
    try {
      const entityType = String(req.query.type || 'book');
      const slug = String(req.query.slug || '');
      if (!slug) return res.json({ newSlug: null });
      const newSlug = await resolvePublicSlugRedirect(entityType, slug);
      res.json({ newSlug });
    } catch {
      res.json({ newSlug: null });
    }
  });

  // Public privacy-conscious analytics tracking endpoint
  app.post('/api/public/analytics', async (req: Request, res: Response) => {
    try {
      const { eventType, path: pagePath, bookId, categoryId, seriesId, sessionId, referrer } =
        req.body || {};
      const validTypes = ['page_view', 'book_view', 'reader_open', 'book_download'];
      if (!validTypes.includes(eventType)) {
        return res.status(400).json({ error: 'نوع الحدث غير صالح.' });
      }

      const ua = String(req.headers['user-agent'] || '');
      let deviceType = 'سطح مكتب';
      if (/mobile|android|iphone/i.test(ua)) {
        deviceType = 'هاتف محمول';
      } else if (/ipad|tablet/i.test(ua)) {
        deviceType = 'جهاز لوحي';
      }

      // Privacy-preserving daily visitor hash (does not store raw IP)
      const ipHeader = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local');
      const daySalt = new Date().toISOString().slice(0, 10);
      const visitorHash = crypto
        .createHash('sha256')
        .update(`${ipHeader}-${ua}-${daySalt}`)
        .digest('hex')
        .slice(0, 16);

      const acceptLang = String(req.headers['accept-language'] || '');
      let country = 'مصر';
      if (acceptLang.includes('ar-SA')) country = 'السعودية';
      else if (acceptLang.includes('ar-AE')) country = 'الإمارات';
      else if (acceptLang.includes('ar-MA')) country = 'المغرب';
      else if (acceptLang.includes('ar-KW')) country = 'الكويت';
      else if (acceptLang.includes('ar-JO')) country = 'الأردن';

      const result = await recordAnalyticsEvent({
        eventType,
        path: pagePath,
        bookId: bookId ? Number(bookId) : null,
        categoryId: categoryId ? Number(categoryId) : null,
        seriesId: seriesId ? Number(seriesId) : null,
        sessionId: sessionId ? String(sessionId) : visitorHash,
        visitorHash,
        referrer: referrer || 'زيارة مباشرة',
        deviceType,
        country,
      });

      res.json({ ok: true, ...result });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'تعذر تسجيل الحدث.' });
    }
  });

  // Public Newsletter Subscription Endpoint
  app.post('/api/public/newsletter/subscribe', async (req: Request, res: Response) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const name = req.body?.name ? String(req.body.name).trim() : null;
      const sourcePath = req.body?.sourcePath ? String(req.body.sourcePath).trim() : '/';

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      if (!email || email.length > 180 || !emailRegex.test(email)) {
        return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      }

      const result = await subscribeToNewsletter({ email, name, sourcePath });
      res.json({ ok: true, status: result.status, message: result.message });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'تعذر تسجيل الاشتراك حالياً.' });
    }
  });

  app.post(
    '/api/admin/books/:id/pdf-ticket',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: Request, res: Response, next) => {
      try {
        const bookId = Number(req.params.id);
        if (!Number.isSafeInteger(bookId) || bookId < 1 || bookId > 2147483647) {
          return res.status(400).json({ error: 'معرف الكتاب غير صالح.' });
        }
        const book = await getBookById(bookId);
        if (!book?.pdfFileId || book.deletedAt) {
          return res.status(404).json({ error: 'لا يوجد ملف PDF متاح لهذا الكتاب.' });
        }
        res.json({ ticket: createPdfPreviewTicket(bookId) });
      } catch (error) {
        next(error);
      }
    }
  );

  function sendBookPdf(disposition: 'inline' | 'attachment') {
    return async (req: Request, res: Response, next: express.NextFunction) => {
      try {
        res.setHeader('Cache-Control', 'private, no-store, no-transform');
        const bookId = Number(req.params.id);
        if (!Number.isSafeInteger(bookId) || bookId < 1 || bookId > 2147483647) {
          return res.status(400).json({ error: 'معرف الكتاب غير صالح.' });
        }
        const book = await getBookById(bookId);
        if (!book || book.deletedAt) {
          return res.status(404).json({ error: 'الكتاب غير موجود.' });
        }

        const reading = disposition === 'inline';
        const hasPreviewTicket = reading && isValidPdfPreviewTicket(bookId, req.query.preview);
        if (!hasPreviewTicket && (book.status !== 'published' || !(reading ? book.allowReading : book.allowDownload))) {
          return res.status(403).json({ error: 'ملف الكتاب غير متاح لهذا الإجراء.' });
        }
        const file = book.pdfFileId && await getBookFileById(book.pdfFileId);
        if (!file || file.fileType !== 'pdf') {
          return res.status(404).json({ error: 'لا يوجد ملف PDF متاح لهذا الكتاب.' });
        }

        const safeTitle = book.title.replace(/[^\p{L}\p{N}\s_-]/gu, '').trim() || 'كتاب-جهاد-حجاج';
        res.sendFile(path.join(PDFS_DIR, path.basename(file.storageKey)), {
          acceptRanges: true,
          cacheControl: false,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `${disposition}; filename="book-${book.id}.pdf"; filename*=UTF-8''${encodeURIComponent(safeTitle)}.pdf`,
          },
        }, (error) => {
          if (!error) return;
          if (!res.headersSent && (error as Error & { status?: number }).status === 404) {
            res.removeHeader('Content-Disposition');
            return void res.status(404).json({ error: 'ملف الـ PDF غير متوفر في وحدة التخزين.' });
          }
          next(error);
        });
      } catch (error) {
        next(error);
      }
    };
  }

  app.get('/api/books/:id/read-pdf', sendBookPdf('inline'));
  app.get('/api/books/:id/download-pdf', sendBookPdf('attachment'));

  // Authenticated User Profile & Role Verification
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    res.json({ user: req.dbUser });
  });

  // Admin Overview & Complete CMS State
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        const [cmsData, analytics30d] = await Promise.all([
          getAdminCompleteData(req.dbUser!.role),
          getAnalyticsReport({ period: '30d' }),
        ]);
        res.json({ ...cmsData, analytics30d });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر جلب بيانات لوحة التحكم.' });
      }
    }
  );

  // Admin File Upload (Cover, Portrait, PDF, Archive Scan)
  app.post(
    '/api/admin/upload',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    (req: AuthRequest, res: Response) => {
      upload.single('file')(req, res, async (err: any) => {
        if (err) {
          return res.status(400).json({
            error: err.message || 'فشل رفع الملف. يرجى التحقق من نوع وحجم الملف.',
          });
        }
        if (!req.file) {
          return res.status(400).json({ error: 'لم يتم اختيار أي ملف للرفع.' });
        }

        try {
          const uploadType = (req.body.uploadType || 'cover') as 'pdf' | 'cover' | 'archive';
          const knownType = ['pdf', 'cover', 'archive'].includes(uploadType);
          const expectedPdf = uploadType === 'pdf';
          const declaredPdf = req.file.mimetype === 'application/pdf';
          if (!knownType || expectedPdf !== declaredPdf || !await matchesUploadSignature(req.file)) {
            await fs.promises.rm(req.file.path, { force: true });
            return res.status(400).json({ error: 'محتوى الملف أو نوعه غير متوافق مع نوع الرفع.' });
          }

          const bookId = req.body.bookId ? Number(req.body.bookId) : null;

          const fileRecord = await recordUploadedFile({
            bookId,
            fileType: uploadType,
            originalName: req.file.originalname,
            storageKey: req.file.filename,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
            uploadedByUid: req.dbUser!.uid,
          });

          let publicUrl = '';
          if (uploadType === 'cover') {
            publicUrl = `/uploads/covers/${req.file.filename}`;
          } else if (uploadType === 'archive') {
            publicUrl = `/uploads/archive/${req.file.filename}`;
          }

          res.json({
            file: fileRecord,
            publicUrl,
          });
        } catch (error: any) {
          await fs.promises.rm(req.file.path, { force: true }).catch(() => undefined);
          console.error('Failed to record uploaded file:', error);
          res.status(500).json({ error: 'تعذر حفظ بيانات الملف.' });
        }
      });
    }
  );

  // Create or Update Book
  app.post(
    '/api/admin/books',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        const body = req.body || {};
        if (!body.title || !String(body.title).trim()) {
          return res.status(400).json({ error: 'عنوان الكتاب حقل إلزامي.' });
        }

        const bookId = await saveBookRecord(body, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, bookId });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حفظ الكتاب.' });
      }
    }
  );

  // Soft-Delete, Restore, or Permanently Delete Book
  app.post(
    '/api/admin/books/:id/action',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        const bookId = Number(req.params.id);
        const action = req.body.action as 'soft_delete' | 'restore' | 'permanent_delete';
        if (!['soft_delete', 'restore', 'permanent_delete'].includes(action)) {
          return res.status(400).json({ error: 'الإجراء المطلوب غير صالح.' });
        }
        if (action === 'permanent_delete' && req.dbUser!.role !== 'super_admin') {
          return res
            .status(403)
            .json({ error: 'الحذف النهائي متاح فقط للمدير العام (Super Admin).' });
        }

        await softDeleteOrRestoreBook(bookId, action, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تنفيذ الإجراء.' });
      }
    }
  );

  // Bulk Update Books
  app.post(
    '/api/admin/books/bulk',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        const { bookIds, operation } = req.body || {};
        if (!Array.isArray(bookIds) || bookIds.length === 0) {
          return res.status(400).json({ error: 'يرجى تحديد كتاب واحد على الأقل.' });
        }
        await bulkUpdateBooks(bookIds.map(Number), operation, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تنفيذ العملية الجماعية.' });
      }
    }
  );

  // Bulk CSV Import
  app.post(
    '/api/admin/books/import-csv',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        const { rows, publishImmediately } = req.body || {};
        if (!Array.isArray(rows) || rows.length === 0) {
          return res.status(400).json({ error: 'لا توجد صفوف صالحة للاستيراد.' });
        }

        let importedCount = 0;
        for (const row of rows) {
          if (!row.title || !String(row.title).trim()) continue;
          await saveBookRecord(
            {
              title: String(row.title).trim(),
              subtitle: row.subtitle ? String(row.subtitle).trim() : null,
              shortDescription: row.shortDescription ? String(row.shortDescription).trim() : null,
              fullDescription: row.fullDescription ? String(row.fullDescription).trim() : null,
              publicationYear: row.publicationYear ? Number(row.publicationYear) : null,
              publisher: row.publisher ? String(row.publisher).trim() : null,
              pageCount: row.pageCount ? Number(row.pageCount) : null,
              isbn: row.isbn ? String(row.isbn).trim() : null,
              status: publishImmediately ? 'published' : 'draft',
              allowReading: row.allowReading !== false,
              allowDownload: row.allowDownload !== false,
              categoryIds: Array.isArray(row.categoryIds) ? row.categoryIds : [],
            },
            {
              uid: req.dbUser!.uid,
              email: req.dbUser!.email,
            }
          );
          importedCount += 1;
        }

        res.json({ ok: true, importedCount });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر استيراد ملف الكتب.' });
      }
    }
  );

  // Save Category
  app.post(
    '/api/admin/categories',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        if (!req.body?.name?.trim()) {
          return res.status(400).json({ error: 'اسم التصنيف مطلوب.' });
        }
        const categoryId = await saveCategoryRecord(req.body, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, categoryId });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حفظ التصنيف.' });
      }
    }
  );

  // Merge or Delete Category
  app.post(
    '/api/admin/categories/:id/delete',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        const categoryId = Number(req.params.id);
        const targetCategoryId = req.body?.targetCategoryId
          ? Number(req.body.targetCategoryId)
          : null;
        await mergeOrDeleteCategory(categoryId, targetCategoryId, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حذف التصنيف.' });
      }
    }
  );

  // Save Series
  app.post(
    '/api/admin/series',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        if (!req.body?.title?.trim()) {
          return res.status(400).json({ error: 'عنوان السلسلة مطلوب.' });
        }
        const seriesId = await saveSeriesRecord(req.body, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, seriesId });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حفظ السلسلة.' });
      }
    }
  );

  // Delete Series
  app.delete(
    '/api/admin/series/:id',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        await deleteSeriesRecord(Number(req.params.id), {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حذف السلسلة.' });
      }
    }
  );

  // Update Site & Homepage Settings
  app.post(
    '/api/admin/settings',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        const updated = await updateSiteSettingsRecord(req.body || {}, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, settings: updated });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تحديث إعدادات الموقع.' });
      }
    }
  );

  // Update Author Biography & Profile
  app.post(
    '/api/admin/author-profile',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        const updated = await updateAuthorProfileRecord(req.body || {}, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, authorProfile: updated });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حفظ السيرة الذاتية.' });
      }
    }
  );

  // Save Journalistic Archive Article
  app.post(
    '/api/admin/articles',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        if (!req.body?.title?.trim()) {
          return res.status(400).json({ error: 'عنوان المقال مطلوب.' });
        }
        const articleId = await saveArticleRecord(req.body, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, articleId });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حفظ المقال الأرشيفي.' });
      }
    }
  );

  // Delete Journalistic Archive Article
  app.delete(
    '/api/admin/articles/:id',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        await deleteArticleRecord(Number(req.params.id), {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حذف المقال.' });
      }
    }
  );

  // Analytics & Reporting API
  app.get(
    '/api/admin/analytics',
    requireAuth,
    requireRoles(['super_admin', 'admin', 'editor']),
    async (req: AuthRequest, res: Response) => {
      try {
        const period = (req.query.period as any) || '30d';
        const from = req.query.from ? String(req.query.from) : undefined;
        const to = req.query.to ? String(req.query.to) : undefined;
        const report = await getAnalyticsReport({ period, from, to });
        res.json(report);
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر جلب تقارير التحليلات.' });
      }
    }
  );

  // Multi-Admin Management (Super Admin Only)
  app.post(
    '/api/admin/users/invite',
    requireAuth,
    requireRoles(['super_admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        const { email, role } = req.body || {};
        if (!email || !String(email).includes('@')) {
          return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
        }
        if (!['super_admin', 'admin', 'editor'].includes(role)) {
          return res.status(400).json({ error: 'الدور المحدد غير صالح.' });
        }
        await manageAdminInvitation(
          { email: String(email), role },
          { uid: req.dbUser!.uid, email: req.dbUser!.email }
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر إرسال الدعوة.' });
      }
    }
  );

  app.patch(
    '/api/admin/users/:id',
    requireAuth,
    requireRoles(['super_admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        await updateAdminUserStatus(Number(req.params.id), req.body || {}, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تعديل صلاحية المستخدم.' });
      }
    }
  );

  // Newsletter Subscribers Admin Endpoints
  app.patch(
    '/api/admin/newsletter/:id',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        const status = req.body?.status;
        if (!['active', 'unsubscribed'].includes(status)) {
          return res.status(400).json({ error: 'حالة الاشتراك غير صالحة.' });
        }
        const updated = await updateNewsletterSubscriberStatus(Number(req.params.id), status, {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true, subscriber: updated });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تحديث حالة المشترك.' });
      }
    }
  );

  app.delete(
    '/api/admin/newsletter/:id',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (req: AuthRequest, res: Response) => {
      try {
        await deleteNewsletterSubscriber(Number(req.params.id), {
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
        });
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر حذف المشترك.' });
      }
    }
  );

  app.get(
    '/api/admin/newsletter/export',
    requireAuth,
    requireRoles(['super_admin', 'admin']),
    async (_req: AuthRequest, res: Response) => {
      try {
        const subscribers = await listNewsletterSubscribers();
        const escapeCsv = (val: string | null | undefined) => {
          const safe = String(val ?? '').replace(/"/g, '""');
          return `"${safe}"`;
        };
        const header = ['البريد الإلكتروني', 'الاسم', 'الحالة', 'تاريخ الاشتراك'].map(escapeCsv).join(',');
        const rows = subscribers.map((sub) =>
          [
            sub.email,
            sub.name || '',
            sub.status === 'active' ? 'نشط' : 'ملغي',
            new Date(sub.createdAt).toISOString().slice(0, 10),
          ]
            .map(escapeCsv)
            .join(',')
        );
        const csvContent = '\uFEFF' + [header, ...rows].join('\n');
        const filename = `gehad-hagag-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(csvContent);
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تصدير قائمة المشتركين.' });
      }
    }
  );

  // Full Database JSON Backup Export (Super Admin Only)
  app.get(
    '/api/admin/backup/export',
    requireAuth,
    requireRoles(['super_admin']),
    async (_req: AuthRequest, res: Response) => {
      try {
        const backup = await exportDatabaseBackupJson();
        const filename = `gehad-hagag-backup-${new Date().toISOString().slice(0, 10)}.json`;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(JSON.stringify(backup, null, 2));
      } catch (error: any) {
        res.status(500).json({ error: error.message || 'تعذر تصدير النسخة الاحتياطية.' });
      }
    }
  );

  app.use('/api', (_req, res) => res.status(404).json({ error: 'المسار غير موجود.' }));
  app.use((error: { status?: number }, _req: Request, res: Response, next: express.NextFunction) => {
    if (res.headersSent) return next(error);
    const status = error.status && error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error('Request failed:', error);
    res.removeHeader('Content-Disposition');
    res.status(status).json({ error: status === 416 ? 'نطاق الملف غير متاح.' : 'تعذر تنفيذ الطلب.' });
  });

  // Vite middleware for development or static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (process.env.SERVE_FRONTEND === 'true') {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, process.env.HOST || '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
