import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  ApiError,
  apiRequest,
  downloadExternalFile,
  normaliseGoogleDriveUrl,
} from './api.js';
import { CONFIG, publicAssetUrl, publicSiteUrl } from './config.js';

const MAX_UPLOAD_BYTES = 80 * 1024 * 1024;

interface SeriesAssignment {
  seriesId: number;
  volumeNumber: number;
}

interface BookFileInfo {
  id: number;
  originalName: string;
  sizeBytes: number;
  mimeType: string;
}

interface AdminBook {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  shortDescription: string | null;
  fullDescription: string | null;
  publicationYear: number | null;
  publisher: string | null;
  pageCount: number | null;
  isbn: string | null;
  keywords: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  status: string;
  isFeatured: boolean;
  featuredPriority: number;
  allowReading: boolean;
  allowDownload: boolean;
  coverUrl: string | null;
  pdfFileId: number | null;
  deletedAt: string | null;
  viewCount?: number;
  readerOpenCount?: number;
  downloadCount?: number;
  categoryIds: number[];
  seriesAssignments: SeriesAssignment[];
  pdfFile: BookFileInfo | null;
}

interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  parentId: number | null;
  sortOrder: number;
  isVisible: boolean;
  isArchived: boolean;
  bookCount?: number;
}

interface AdminSeries {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  coverUrl: string | null;
  isVisible: boolean;
  isFeatured: boolean;
  sortOrder: number;
  bookCount?: number;
}

interface AdminOverview {
  settings: Record<string, unknown> | null;
  authorProfile: Record<string, unknown> | null;
  books: AdminBook[];
  categories: AdminCategory[];
  series: AdminSeries[];
  warnings: Array<{ id: string; message: string; severity: string }>;
  analytics30d: Record<string, unknown> | null;
}

interface UploadResponse {
  file: BookFileInfo & { fileType?: string };
  publicUrl: string;
}

const SAVE_BOOK_FIELDS = [
  'title',
  'subtitle',
  'slug',
  'shortDescription',
  'fullDescription',
  'publicationYear',
  'publisher',
  'pageCount',
  'isbn',
  'keywords',
  'seoTitle',
  'seoDescription',
  'status',
  'isFeatured',
  'featuredPriority',
  'allowReading',
  'allowDownload',
  'coverUrl',
  'pdfFileId',
  'categoryIds',
  'seriesAssignments',
] as const;

const SETTINGS_FIELDS = [
  'siteName',
  'authorTitle',
  'heroIntro',
  'contactPhone',
  'contactEmail',
  'contactLocation',
  'footerText',
  'socialLinksJson',
  'defaultAllowReading',
  'defaultAllowDownload',
] as const;

const PROFILE_FIELDS = [
  'fullBio',
  'shortBio',
  'journalisticBackground',
  'literaryBackground',
  'milestonesJson',
  'achievementsJson',
] as const;

function textResult(payload: unknown): CallToolResult {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  return { content: [{ type: 'text', text }] };
}

function errorResult(error: unknown): CallToolResult {
  if (error instanceof ApiError) {
    return {
      isError: true,
      content: [{ type: 'text', text: `تعذر تنفيذ الطلب (HTTP ${error.status}): ${error.message}` }],
    };
  }
  const message = error instanceof Error ? error.message : 'خطأ غير متوقع.';
  return {
    isError: true,
    content: [{ type: 'text', text: `تعذر تنفيذ الطلب: ${message}` }],
  };
}

function safe<Args>(handler: (args: Args) => Promise<CallToolResult>) {
  return async (args: Args): Promise<CallToolResult> => {
    try {
      return await handler(args);
    } catch (error) {
      return errorResult(error);
    }
  };
}

async function fetchOverview(): Promise<AdminOverview> {
  return apiRequest<AdminOverview>('/api/admin/overview');
}

function findBook(overview: AdminOverview, id?: number, slug?: string): AdminBook {
  const book = id
    ? overview.books.find((item) => item.id === id)
    : overview.books.find((item) => item.slug === slug);
  if (!book) {
    throw new ApiError(404, id ? `مفيش كتاب برقم ${id}.` : `مفيش كتاب برابط ${slug}.`);
  }
  return book;
}

function briefBook(book: AdminBook, overview: AdminOverview) {
  const categoryTitles = (book.categoryIds || [])
    .map((id) => overview.categories.find((category) => category.id === id)?.name)
    .filter(Boolean);
  return {
    id: book.id,
    title: book.title,
    slug: book.slug,
    status: book.status,
    year: book.publicationYear,
    publisher: book.publisher,
    coverUrl: book.coverUrl,
    coverAbsoluteUrl: publicAssetUrl(book.coverUrl),
    pdf: book.pdfFile ? { fileId: book.pdfFile.id, name: book.pdfFile.originalName, sizeBytes: book.pdfFile.sizeBytes } : null,
    categories: categoryTitles,
    publicUrl: publicSiteUrl(`/book/${encodeURIComponent(book.slug)}`),
    deleted: Boolean(book.deletedAt),
  };
}

function fullBook(book: AdminBook, overview: AdminOverview) {
  const categoryTitles = (book.categoryIds || [])
    .map((id) => overview.categories.find((category) => category.id === id)?.name)
    .filter(Boolean);
  const seriesTitles = (book.seriesAssignments || [])
    .map((assignment) => {
      const series = overview.series.find((item) => item.id === assignment.seriesId);
      return series ? { seriesId: series.id, title: series.title, volumeNumber: assignment.volumeNumber } : null;
    })
    .filter(Boolean);
  return {
    ...book,
    deleted: Boolean(book.deletedAt),
    coverAbsoluteUrl: publicAssetUrl(book.coverUrl),
    categories: categoryTitles,
    series: seriesTitles,
    publicUrl: publicSiteUrl(`/book/${encodeURIComponent(book.slug)}`),
  };
}

/** Builds the full save payload from the current record so a patch never wipes fields. */
function bookSavePayload(book: AdminBook, patch: Record<string, unknown> = {}) {
  const payload: Record<string, unknown> = {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle,
    slug: book.slug,
    shortDescription: book.shortDescription,
    fullDescription: book.fullDescription,
    publicationYear: book.publicationYear,
    publisher: book.publisher,
    pageCount: book.pageCount,
    isbn: book.isbn,
    keywords: book.keywords,
    seoTitle: book.seoTitle,
    seoDescription: book.seoDescription,
    status: book.status,
    isFeatured: book.isFeatured,
    featuredPriority: book.featuredPriority,
    allowReading: book.allowReading,
    allowDownload: book.allowDownload,
    coverUrl: book.coverUrl,
    pdfFileId: book.pdfFileId,
    categoryIds: book.categoryIds || [],
    seriesAssignments: book.seriesAssignments || [],
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) payload[key] = value;
  }
  return payload;
}

async function saveBook(payload: Record<string, unknown>): Promise<number> {
  const response = await apiRequest<{ ok: boolean; bookId: number }>('/api/admin/books', {
    body: payload,
  });
  return Number(response.bookId);
}

function pickDefined(source: Record<string, unknown>, keys: readonly string[]) {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    if (source[key] !== undefined) picked[key] = source[key];
  }
  return picked;
}

function wordCount(value: string | null | undefined): number {
  return (value || '').split(/\s+/).filter(Boolean).length;
}

async function fetchSitemapUrlCount(): Promise<{ count: number; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(publicSiteUrl('/sitemap.xml'), { signal: controller.signal });
    if (!response.ok) return { count: 0, error: `sitemap رجّع HTTP ${response.status}` };
    const xml = await response.text();
    return { count: (xml.match(/<loc>/g) || []).length };
  } catch {
    return { count: 0, error: 'تعذر قراءة sitemap من الموقع العام.' };
  } finally {
    clearTimeout(timeout);
  }
}

function currentRole(): Promise<{ role: string; email?: string }> {
  return apiRequest<{ user: { role: string; email?: string } }>('/api/auth/me').then((data) => data.user);
}

function buildReindexUrls(overview: AdminOverview): string[] {
  const urls = new Set<string>([
    publicSiteUrl('/'),
    publicSiteUrl('/books'),
    publicSiteUrl('/series'),
    publicSiteUrl('/about'),
    publicSiteUrl('/contact'),
  ]);
  for (const book of overview.books) {
    if (book.deletedAt || book.status !== 'published') continue;
    urls.add(publicSiteUrl(`/book/${encodeURIComponent(book.slug)}`));
  }
  for (const category of overview.categories) {
    urls.add(publicSiteUrl(`/category/${encodeURIComponent(category.slug)}`));
  }
  for (const series of overview.series) {
    urls.add(publicSiteUrl(`/series/${encodeURIComponent(series.slug)}`));
  }
  return [...urls];
}

export function registerTools(server: McpServer): void {
  // 1. site_overview
  server.registerTool(
    'site_overview',
    {
      description:
        'ملخص عام لموقع gehadhagag.com: اسم الموقع وبيانات التواصل، عدد الكتب (منشور/مسودة/محذوف)، الأقسام والسلاسل، آخر تحليلات 30 يوم، والتحذيرات (كتب بدون غلاف أو PDF…). استخدمه كأول أداة قبل أي قرار.',
      inputSchema: {},
    },
    safe(async () => {
      const overview = await fetchOverview();
      const books = overview.books;
      const active = books.filter((book) => !book.deletedAt);
      const settings = overview.settings || {};
      return textResult({
        siteName: settings.siteName ?? null,
        authorTitle: settings.authorTitle ?? null,
        contact: {
          email: settings.contactEmail ?? null,
          phone: settings.contactPhone ?? null,
          location: settings.contactLocation ?? null,
        },
        counts: {
          booksTotal: active.length,
          booksPublished: active.filter((book) => book.status === 'published').length,
          booksDraft: active.filter((book) => book.status === 'draft').length,
          booksArchived: active.filter((book) => book.status === 'archived').length,
          booksDeleted: books.length - active.length,
          categories: overview.categories.length,
          series: overview.series.length,
        },
        analytics30d: overview.analytics30d,
        warnings: overview.warnings,
      });
    })
  );

  // 2. list_books
  server.registerTool(
    'list_books',
    {
      description:
        'يعرض قائمة مختصرة بالكتب (id، العنوان، الرابط، الحالة، السنة، الناشر، الغلاف، ملف PDF). يدعم الفلترة بالحالة أو القسم أو البحث بالاسم، والتقسيم بـlimit/offset.',
      inputSchema: {
        status: z.enum(['draft', 'published', 'archived', 'deleted', 'all']).optional()
          .describe('فلتر الحالة. الافتراضي: كل الكتب غير المحذوفة.'),
        categoryId: z.number().int().positive().optional().describe('رقم القسم لفلترة كتبه.'),
        search: z.string().trim().min(1).optional().describe('بحث في العنوان أو الرابط أو ISBN.'),
        limit: z.number().int().min(1).max(100).optional().describe('عدد النتائج (افتراضي 25، أقصى 100).'),
        offset: z.number().int().min(0).optional().describe('عدد النتائج المتخطاة (افتراضي 0).'),
      },
    },
    safe(async (args) => {
      const overview = await fetchOverview();
      const status = args.status || 'all';
      const limit = args.limit ?? 25;
      const offset = args.offset ?? 0;
      const search = (args.search || '').toLowerCase();

      let books = overview.books;
      if (status !== 'all') {
        books = status === 'deleted'
          ? books.filter((book) => Boolean(book.deletedAt))
          : books.filter((book) => !book.deletedAt && book.status === status);
      } else {
        books = books.filter((book) => !book.deletedAt);
      }
      if (args.categoryId) {
        books = books.filter((book) => (book.categoryIds || []).includes(args.categoryId!));
      }
      if (search) {
        books = books.filter((book) =>
          [book.title, book.slug, book.isbn]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(search))
        );
      }

      const total = books.length;
      const page = books.slice(offset, offset + limit);
      return textResult({
        total,
        offset,
        limit,
        books: page.map((book) => briefBook(book, overview)),
      });
    })
  );

  // 3. get_book
  server.registerTool(
    'get_book',
    {
      description:
        'يرجّع كل بيانات كتاب واحد (بما فيها الوصف الكامل وSEO والأقسام والسلاسل وملف PDF) والرابط العام. مرّر id أو slug.',
      inputSchema: {
        bookId: z.number().int().positive().optional().describe('رقم الكتاب.'),
        slug: z.string().trim().min(1).optional().describe('رابط الكتاب (slug).'),
      },
    },
    safe(async (args) => {
      if (!args.bookId && !args.slug) {
        return errorResult(new ApiError(400, 'لازم تمرّر bookId أو slug.'));
      }
      const overview = await fetchOverview();
      const book = findBook(overview, args.bookId, args.slug);
      return textResult(fullBook(book, overview));
    })
  );

  // 4. create_book
  server.registerTool(
    'create_book',
    {
      description:
        'ينشئ كتابًا جديدًا في الموقع. الوصف والبيانات لازم تكون من جهاد أو من نص الكتاب نفسه — ممنوع اختراع أي معلومة. اترك الحقول غير المعروفة فاضية. ابدأ بـstatus=draft ثم انشر بعد المراجعة.',
      inputSchema: {
        title: z.string().trim().min(1).describe('عنوان الكتاب (إلزامي).'),
        subtitle: z.string().trim().optional().describe('العنوان الفرعي.'),
        slug: z.string().trim().optional().describe('رابط لاتيني/عربي مخصص (اختياري).'),
        shortDescription: z.string().trim().optional().describe('وصف قصير للكروت وشبكات البحث.'),
        fullDescription: z.string().trim().optional().describe('الوصف الكامل (٣٠٠ كلمة أو أكثر يُفضّل للسيو).'),
        publisher: z.string().trim().optional().describe('دار النشر.'),
        publicationYear: z.number().int().min(1000).max(2200).optional().describe('سنة النشر.'),
        pageCount: z.number().int().positive().optional().describe('عدد الصفحات.'),
        isbn: z.string().trim().optional().describe('رقم ISBN.'),
        keywords: z.string().trim().optional().describe('كلمات مفتاحية مفصولة بفواصل.'),
        seoTitle: z.string().trim().optional().describe('عنوان SEO.'),
        seoDescription: z.string().trim().optional().describe('وصف SEO.'),
        status: z.enum(['draft', 'published']).optional().describe('draft افتراضيًا.'),
        isFeatured: z.boolean().optional().describe('كتاب مميز في الصفحة الرئيسية.'),
        allowReading: z.boolean().optional().describe('السماح بالقراءة داخل الموقع.'),
        allowDownload: z.boolean().optional().describe('السماح بتحميل PDF.'),
        categoryIds: z.array(z.number().int().positive()).optional().describe('أرقام الأقسام.'),
        seriesAssignments: z
          .array(z.object({ seriesId: z.number().int().positive(), volumeNumber: z.number().int().positive() }))
          .optional()
          .describe('ربط السلسلة ورقم المجلد.'),
        coverUrl: z.string().trim().optional().describe('رابط الغلاف أو مسار /uploads/...'),
        pdfFileId: z.number().int().positive().optional().describe('رقم ملف PDF مرفوع مسبقًا.'),
      },
    },
    safe(async (args) => {
      const overview = await fetchOverview();
      const payload: Record<string, unknown> = {
        title: args.title,
        status: args.status || 'draft',
      };
      for (const field of SAVE_BOOK_FIELDS) {
        const value = (args as Record<string, unknown>)[field];
        if (value !== undefined && field !== 'title') payload[field] = value;
      }
      const bookId = await saveBook(payload);
      const refreshed = await fetchOverview();
      const book = findBook(refreshed, bookId);
      return textResult({ ok: true, bookId, book: briefBook(book, refreshed) });
    })
  );

  // 5. update_book
  server.registerTool(
    'update_book',
    {
      description:
        'يعدّل بيانات كتاب موجود (العنوان، الوصف، SEO، الأقسام، الغلاف، الحالة…). بيقرا بيانات الكتاب الحالية الأول ويدمج التغييرات، فالحقول اللي مش هتبعتها بتفضل زي ما هي.',
      inputSchema: {
        bookId: z.number().int().positive().describe('رقم الكتاب المطلوب تعديله.'),
        title: z.string().trim().min(1).optional().describe('عنوان جديد.'),
        subtitle: z.string().trim().nullable().optional().describe('العنوان الفرعي.'),
        slug: z.string().trim().optional().describe('رابط جديد (هيتسجّل تحويل من القديم).'),
        shortDescription: z.string().trim().nullable().optional().describe('وصف قصير.'),
        fullDescription: z.string().trim().nullable().optional().describe('الوصف الكامل.'),
        publisher: z.string().trim().nullable().optional(),
        publicationYear: z.number().int().min(1000).max(2200).nullable().optional(),
        pageCount: z.number().int().positive().nullable().optional(),
        isbn: z.string().trim().nullable().optional(),
        keywords: z.string().trim().nullable().optional(),
        seoTitle: z.string().trim().nullable().optional(),
        seoDescription: z.string().trim().nullable().optional(),
        status: z.enum(['draft', 'published', 'archived']).optional(),
        isFeatured: z.boolean().optional(),
        featuredPriority: z.number().int().optional(),
        allowReading: z.boolean().optional(),
        allowDownload: z.boolean().optional(),
        coverUrl: z.string().trim().nullable().optional(),
        pdfFileId: z.number().int().positive().nullable().optional(),
        categoryIds: z.array(z.number().int().positive()).optional().describe('قائمة الأقسام الجديدة (تستبدل القديمة).'),
        seriesAssignments: z
          .array(z.object({ seriesId: z.number().int().positive(), volumeNumber: z.number().int().positive() }))
          .optional()
          .describe('قائمة السلاسل الجديدة (تستبدل القديمة).'),
      },
    },
    safe(async (args) => {
      const overview = await fetchOverview();
      const book = findBook(overview, args.bookId);
      const patch = pickDefined(args as Record<string, unknown>, SAVE_BOOK_FIELDS);
      const bookId = await saveBook(bookSavePayload(book, patch));
      const refreshed = await fetchOverview();
      return textResult({ ok: true, bookId, book: briefBook(findBook(refreshed, bookId), refreshed) });
    })
  );

  // 6. upload_book_file
  server.registerTool(
    'upload_book_file',
    {
      description:
        'يرفع ملف PDF للكتاب ويربطه بيه. مرّر رابط تحميل مباشر (يدعم روابط Google Drive) أو محتوى الملف بـbase64. بيتأكد إن الملف PDF حقيقي (%PDF-) والحجم ≤ 80MB، وبعدها يربط الملف بالكتاب ويظبط صلاحيات القراءة/التحميل لو محددة.',
      inputSchema: {
        bookId: z.number().int().positive().describe('رقم الكتاب.'),
        pdfBase64: z.string().min(1).optional().describe('محتوى PDF مُرمّز base64 (بديل fileUrl).'),
        fileUrl: z.string().url().optional().describe('رابط تحميل مباشر أو رابط Google Drive.'),
        filename: z.string().trim().optional().describe('اسم الملف (للعرض فقط).'),
        allowReading: z.boolean().optional().describe('ظبط صلاحية القراءة بعد الرفع.'),
        allowDownload: z.boolean().optional().describe('ظبط صلاحية التحميل بعد الرفع.'),
      },
    },
    safe(async (args) => {
      if (Boolean(args.pdfBase64) === Boolean(args.fileUrl)) {
        return errorResult(new ApiError(400, 'مرّر pdfBase64 أو fileUrl — واحد منهم بالظبط.'));
      }

      let buffer: Buffer;
      if (args.pdfBase64) {
        buffer = Buffer.from(args.pdfBase64, 'base64');
      } else {
        const url = normaliseGoogleDriveUrl(args.fileUrl!);
        buffer = (await downloadExternalFile(url, MAX_UPLOAD_BYTES)).buffer;
      }

      if (buffer.byteLength === 0) {
        return errorResult(new ApiError(400, 'الملف فاضي.'));
      }
      if (buffer.byteLength > MAX_UPLOAD_BYTES) {
        return errorResult(new ApiError(413, 'حجم الملف أكبر من 80 ميجابايت.'));
      }
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return errorResult(new ApiError(400, 'الملف مش PDF صالح (مفيش توقيع %PDF- في أوله).'));
      }

      const filename = args.filename?.trim() || `book-${args.bookId}.pdf`;
      const form = new FormData();
      form.append('uploadType', 'pdf');
      form.append('bookId', String(args.bookId));
      form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename.endsWith('.pdf') ? filename : `${filename}.pdf`);

      const uploaded = await apiRequest<UploadResponse>('/api/admin/upload', { form });

      const overview = await fetchOverview();
      const book = findBook(overview, args.bookId);
      const patch: Record<string, unknown> = { pdfFileId: uploaded.file.id };
      if (args.allowReading !== undefined) patch.allowReading = args.allowReading;
      if (args.allowDownload !== undefined) patch.allowDownload = args.allowDownload;
      await saveBook(bookSavePayload(book, patch));

      return textResult({
        ok: true,
        bookId: args.bookId,
        pdfFileId: uploaded.file.id,
        originalName: uploaded.file.originalName,
        sizeBytes: uploaded.file.sizeBytes,
        readUrl: publicSiteUrl(`/api/books/${args.bookId}/read-pdf`),
        downloadUrl: publicSiteUrl(`/api/books/${args.bookId}/download-pdf`),
      });
    })
  );

  // 7. upload_book_cover
  server.registerTool(
    'upload_book_cover',
    {
      description:
        'يرفع صورة غلاف للكتاب (JPG أو PNG أو WEBP) من رابط مباشر أو base64، ويتحقق من توقيع الصورة، وبعدها يربطها بالكتاب.',
      inputSchema: {
        bookId: z.number().int().positive().describe('رقم الكتاب.'),
        imageBase64: z.string().min(1).optional().describe('محتوى الصورة مُرمّز base64.'),
        imageUrl: z.string().url().optional().describe('رابط مباشر للصورة.'),
        filename: z.string().trim().optional().describe('اسم الملف (للعرض فقط).'),
      },
    },
    safe(async (args) => {
      if (Boolean(args.imageBase64) === Boolean(args.imageUrl)) {
        return errorResult(new ApiError(400, 'مرّر imageBase64 أو imageUrl — واحد منهم بالظبط.'));
      }

      const buffer = args.imageBase64
        ? Buffer.from(args.imageBase64, 'base64')
        : (await downloadExternalFile(args.imageUrl!, MAX_UPLOAD_BYTES)).buffer;

      if (buffer.byteLength === 0) return errorResult(new ApiError(400, 'الصورة فاضية.'));
      if (buffer.byteLength > MAX_UPLOAD_BYTES) {
        return errorResult(new ApiError(413, 'حجم الصورة أكبر من 80 ميجابايت.'));
      }

      const header = buffer.subarray(0, 12);
      let mimeType: string;
      let extension: string;
      if (header.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
        mimeType = 'image/jpeg';
        extension = '.jpg';
      } else if (header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
        mimeType = 'image/png';
        extension = '.png';
      } else if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') {
        mimeType = 'image/webp';
        extension = '.webp';
      } else {
        return errorResult(new ApiError(400, 'الصورة لازم تكون JPG أو PNG أو WEBP (التوقيع مش متطابق).'));
      }

      let filename = args.filename?.trim() || `cover-${args.bookId}${extension}`;
      if (!/\.[a-z0-9]+$/i.test(filename)) filename = `${filename}${extension}`;

      const form = new FormData();
      form.append('uploadType', 'cover');
      form.append('bookId', String(args.bookId));
      form.append('file', new Blob([buffer], { type: mimeType }), filename);

      const uploaded = await apiRequest<UploadResponse>('/api/admin/upload', { form });
      if (!uploaded.publicUrl) {
        return errorResult(new ApiError(500, 'الملف اترفع لكن الـ API مرجّعش مسار الغلاف.'));
      }

      const overview = await fetchOverview();
      const book = findBook(overview, args.bookId);
      await saveBook(bookSavePayload(book, { coverUrl: uploaded.publicUrl }));

      return textResult({
        ok: true,
        bookId: args.bookId,
        coverUrl: uploaded.publicUrl,
        coverAbsoluteUrl: publicAssetUrl(uploaded.publicUrl),
        sizeBytes: uploaded.file.sizeBytes,
      });
    })
  );

  // 8. publish_book / unpublish_book
  const setStatus = async (bookId: number, status: 'published' | 'draft') => {
    const overview = await fetchOverview();
    const book = findBook(overview, bookId);
    if (!book.pdfFileId && status === 'published' && (book.allowReading || book.allowDownload)) {
      // Not a hard blocker, but make the state explicit in the response.
    }
    await saveBook(bookSavePayload(book, { status }));
    const refreshed = await fetchOverview();
    return textResult({ ok: true, book: briefBook(findBook(refreshed, bookId), refreshed) });
  };

  server.registerTool(
    'publish_book',
    {
      description: 'ينشر كتابًا (status=published). لو الكتاب مفعّل للقراءة أو التحميل بدون PDF، هيظهر بس الكتب هتفضل ناقصة ملف — راجع النتيجة.',
      inputSchema: { bookId: z.number().int().positive().describe('رقم الكتاب.') },
    },
    safe(async (args) => setStatus(args.bookId, 'published'))
  );

  server.registerTool(
    'unpublish_book',
    {
      description: 'يرجّع الكتاب لمسودة (status=draft) فيختفي من الموقع العام من غير حذف.',
      inputSchema: { bookId: z.number().int().positive().describe('رقم الكتاب.') },
    },
    safe(async (args) => setStatus(args.bookId, 'draft'))
  );

  // 9. delete_book
  server.registerTool(
    'delete_book',
    {
      description:
        'يحذف كتابًا. mode=soft ينقله لسلة المحذوفات (قابل للاستعادة)، وmode=permanent حذف نهائي متاح للمدير العام فقط. لازم confirm=true وإلا العملية تترفض.',
      inputSchema: {
        bookId: z.number().int().positive().describe('رقم الكتاب.'),
        mode: z.enum(['soft', 'permanent']).describe('نوع الحذف.'),
        confirm: z.boolean().describe('لازم true للتأكيد.'),
      },
    },
    safe(async (args) => {
      if (args.confirm !== true) {
        return errorResult(new ApiError(400, 'الحذف محتاج تأكيد صريح: confirm=true.'));
      }
      if (args.mode === 'permanent') {
        const user = await currentRole();
        if (user.role !== 'super_admin') {
          return errorResult(
            new ApiError(
              403,
              'الحذف النهائي متاح للمدير العام (super_admin) بس. استخدم mode=soft لنقل الكتاب لسلة المحذوفات.'
            )
          );
        }
      }
      await apiRequest(`/api/admin/books/${args.bookId}/action`, {
        body: { action: args.mode === 'permanent' ? 'permanent_delete' : 'soft_delete' },
      });
      return textResult({
        ok: true,
        bookId: args.bookId,
        mode: args.mode,
        message: args.mode === 'permanent' ? 'تم الحذف النهائي.' : 'تم نقل الكتاب لسلة المحذوفات.',
      });
    })
  );

  // 10. categories
  server.registerTool(
    'list_categories',
    {
      description: 'يعرض كل الأقسام في الموقع مع عدد كتب كل قسم وحالة الظهور.',
      inputSchema: {},
    },
    safe(async () => {
      const overview = await fetchOverview();
      return textResult({
        total: overview.categories.length,
        categories: overview.categories.map((category) => ({
          id: category.id,
          name: category.name,
          slug: category.slug,
          description: category.description,
          parentId: category.parentId,
          sortOrder: category.sortOrder,
          isVisible: category.isVisible,
          isArchived: category.isArchived,
          bookCount: category.bookCount ?? 0,
        })),
      });
    })
  );

  server.registerTool(
    'create_category',
    {
      description: 'ينشئ قسمًا جديدًا. الاسم إلزامي، والرابط بيتولّد تلقائيًا لو مش مبعوت.',
      inputSchema: {
        name: z.string().trim().min(1).describe('اسم القسم.'),
        description: z.string().trim().optional().describe('وصف القسم.'),
        slug: z.string().trim().optional().describe('رابط مخصص.'),
        parentId: z.number().int().positive().optional().describe('رقم القسم الأب (اختياري).'),
        sortOrder: z.number().int().optional().describe('ترتيب الظهور.'),
        isVisible: z.boolean().optional().describe('ظاهر في الموقع (افتراضي true).'),
      },
    },
    safe(async (args) => {
      const response = await apiRequest<{ ok: boolean; categoryId: number }>('/api/admin/categories', {
        body: pickDefined(args as Record<string, unknown>, [
          'name',
          'description',
          'slug',
          'parentId',
          'sortOrder',
          'isVisible',
        ]),
      });
      return textResult({ ok: true, categoryId: response.categoryId });
    })
  );

  server.registerTool(
    'update_category',
    {
      description: 'يعدّل قسمًا موجودًا (الاسم، الوصف، الرابط، الترتيب، الظهور). بيحافظ على باقي القيم زي ما هي.',
      inputSchema: {
        categoryId: z.number().int().positive().describe('رقم القسم.'),
        name: z.string().trim().min(1).optional().describe('اسم جديد.'),
        description: z.string().trim().nullable().optional(),
        slug: z.string().trim().optional(),
        parentId: z.number().int().positive().nullable().optional(),
        sortOrder: z.number().int().optional(),
        isVisible: z.boolean().optional(),
        isArchived: z.boolean().optional(),
      },
    },
    safe(async (args) => {
      const overview = await fetchOverview();
      const category = overview.categories.find((item) => item.id === args.categoryId);
      if (!category) throw new ApiError(404, `مفيش قسم برقم ${args.categoryId}.`);

      const body: Record<string, unknown> = {
        id: category.id,
        name: args.name ?? category.name,
        slug: args.slug ?? category.slug,
        description: args.description !== undefined ? args.description : category.description,
        parentId: args.parentId !== undefined ? args.parentId : category.parentId,
        sortOrder: args.sortOrder !== undefined ? args.sortOrder : category.sortOrder,
        isVisible: args.isVisible !== undefined ? args.isVisible : category.isVisible,
        isArchived: args.isArchived !== undefined ? args.isArchived : category.isArchived,
      };
      await apiRequest('/api/admin/categories', { body });
      return textResult({ ok: true, categoryId: category.id });
    })
  );

  server.registerTool(
    'delete_category',
    {
      description:
        'يحذف قسمًا. لو فيه كتب مرتبطة، استخدم targetCategoryId لنقل الكتب لقسم تاني قبل الحذف (وممكن من غيره الكتب تفضل بدون قسم).',
      inputSchema: {
        categoryId: z.number().int().positive().describe('رقم القسم المطلوب حذفه.'),
        targetCategoryId: z.number().int().positive().optional().describe('قسم بديل تتنقل له الكتب.'),
      },
    },
    safe(async (args) => {
      await apiRequest(`/api/admin/categories/${args.categoryId}/delete`, {
        body: args.targetCategoryId ? { targetCategoryId: args.targetCategoryId } : {},
      });
      return textResult({
        ok: true,
        categoryId: args.categoryId,
        mergedInto: args.targetCategoryId ?? null,
      });
    })
  );

  // 11. series
  server.registerTool(
    'list_series',
    {
      description: 'يعرض كل سلاسل الكتب مع عدد الكتب في كل سلسلة.',
      inputSchema: {},
    },
    safe(async () => {
      const overview = await fetchOverview();
      return textResult({
        total: overview.series.length,
        series: overview.series.map((series) => ({
          id: series.id,
          title: series.title,
          slug: series.slug,
          description: series.description,
          isVisible: series.isVisible,
          isFeatured: series.isFeatured,
          sortOrder: series.sortOrder,
          bookCount: series.bookCount ?? 0,
        })),
      });
    })
  );

  server.registerTool(
    'create_series',
    {
      description: 'ينشئ سلسلة كتب جديدة (مجموعة كتب مترابطة بترتيب مجلدات).',
      inputSchema: {
        title: z.string().trim().min(1).describe('عنوان السلسلة.'),
        description: z.string().trim().optional().describe('وصف السلسلة.'),
        slug: z.string().trim().optional().describe('رابط مخصص.'),
        isVisible: z.boolean().optional(),
        isFeatured: z.boolean().optional(),
        sortOrder: z.number().int().optional(),
      },
    },
    safe(async (args) => {
      const response = await apiRequest<{ ok: boolean; seriesId: number }>('/api/admin/series', {
        body: pickDefined(args as Record<string, unknown>, [
          'title',
          'description',
          'slug',
          'isVisible',
          'isFeatured',
          'sortOrder',
        ]),
      });
      return textResult({ ok: true, seriesId: response.seriesId });
    })
  );

  // 12. update_site_settings
  server.registerTool(
    'update_site_settings',
    {
      description:
        'يعدّل إعدادات الموقع العامة (اسم الموقع، وصف الكاتب، مقدمة الرئيسية، بيانات التواصل، الفوتر، روابط التواصل، افتراضي القراءة/التحميل). بيبعت القيم الحالية مع التغيير فمفيش حقل بيتمسح.',
      inputSchema: {
        siteName: z.string().trim().min(1).optional(),
        authorTitle: z.string().trim().min(1).optional(),
        heroIntro: z.string().trim().optional(),
        contactPhone: z.string().trim().nullable().optional(),
        contactEmail: z.string().trim().nullable().optional(),
        contactLocation: z.string().trim().nullable().optional(),
        footerText: z.string().trim().nullable().optional(),
        socialLinksJson: z.string().optional().describe('روابط التواصل كـJSON نصّي.'),
        defaultAllowReading: z.boolean().optional(),
        defaultAllowDownload: z.boolean().optional(),
      },
    },
    safe(async (args) => {
      const overview = await fetchOverview();
      const current = overview.settings || {};
      const patch = pickDefined(args as Record<string, unknown>, SETTINGS_FIELDS);
      const body: Record<string, unknown> = {};
      for (const field of SETTINGS_FIELDS) {
        body[field] = patch[field] !== undefined ? patch[field] : current[field];
      }
      const response = await apiRequest<{ ok: boolean; settings: Record<string, unknown> }>(
        '/api/admin/settings',
        { body }
      );
      return textResult({ ok: true, settings: response.settings });
    })
  );

  // 13. update_author_profile
  server.registerTool(
    'update_author_profile',
    {
      description:
        'يعدّل سيرة الكاتب: النبذة القصيرة والكاملة، الخلفية الصحفية والأدبية، والإنجازات والمحطات (JSON نصّي). بيحافظ على الحقول غير المبعوتة.',
      inputSchema: {
        fullBio: z.string().trim().optional().describe('السيرة الكاملة.'),
        shortBio: z.string().trim().optional().describe('نبذة قصيرة.'),
        journalisticBackground: z.string().trim().optional().describe('الخلفية الصحفية.'),
        literaryBackground: z.string().trim().optional().describe('الخلفية الأدبية.'),
        milestonesJson: z.string().optional().describe('المحطات كـJSON نصّي.'),
        achievementsJson: z.string().optional().describe('الإنجازات كـJSON نصّي.'),
      },
    },
    safe(async (args) => {
      const overview = await fetchOverview();
      const current = overview.authorProfile || {};
      const patch = pickDefined(args as Record<string, unknown>, PROFILE_FIELDS);
      const body: Record<string, unknown> = {};
      for (const field of PROFILE_FIELDS) {
        body[field] = patch[field] !== undefined ? patch[field] : current[field];
      }
      const response = await apiRequest<{ ok: boolean; authorProfile: Record<string, unknown> }>(
        '/api/admin/author-profile',
        { body }
      );
      return textResult({ ok: true, authorProfile: response.authorProfile });
    })
  );

  // 14. import_books
  server.registerTool(
    'import_books',
    {
      description:
        'يستورد قائمة كتب دفعة واحدة. كل صف بنفس حقول create_book. الافتراضي إنها تتضاف كمسودات؛ لو publishImmediately=true تتنشر فورًا. بيانات الكتب لازم تكون حقيقية من جهاد أو من نصوص الكتب — ممنوع اختراعها.',
      inputSchema: {
        rows: z
          .array(
            z.object({
              title: z.string().trim().min(1),
              subtitle: z.string().trim().optional(),
              shortDescription: z.string().trim().optional(),
              fullDescription: z.string().trim().optional(),
              publisher: z.string().trim().optional(),
              publicationYear: z.number().int().min(1000).max(2200).optional(),
              pageCount: z.number().int().positive().optional(),
              isbn: z.string().trim().optional(),
              allowReading: z.boolean().optional(),
              allowDownload: z.boolean().optional(),
              categoryIds: z.array(z.number().int().positive()).optional(),
            })
          )
          .min(1)
          .describe('صفوف الكتب.'),
        publishImmediately: z.boolean().optional().describe('نشر فوري (افتراضي false = مسودات).'),
      },
    },
    safe(async (args) => {
      const response = await apiRequest<{ ok: boolean; importedCount: number }>(
        '/api/admin/books/import-csv',
        { body: { rows: args.rows, publishImmediately: Boolean(args.publishImmediately) } }
      );
      return textResult({
        ok: true,
        importedCount: response.importedCount,
        published: Boolean(args.publishImmediately),
        note:
          'الاستيراد عبر هذا المسار بيحفظ البيانات الأساسية (العنوان/الوصف/الناشر/السنة/الصفحات/ISBN/الأقسام). الغلاف وPDF والكلمات المفتاحية وSEO بتتضاف بعد كده بـupdate_book أو أدوات الرفع.',
      });
    })
  );

  // 15. seo_report
  server.registerTool(
    'seo_report',
    {
      description:
        'تقرير SEO شامل: لكل كتاب، ايه الناقص من (عنوان SEO، وصف SEO، وصف قصير، وصف كامل ≥300 كلمة، الناشر، السنة، الصفحات، ISBN، الكلمات المفتاحية، الغلاف، PDF)، + عدد روابط الـsitemap الحيّة + نواقص إعدادات الموقع + توصيات مرتّبة.',
      inputSchema: {},
    },
    safe(async () => {
      const overview = await fetchOverview();
      const sitemap = await fetchSitemapUrlCount();
      const active = overview.books.filter((book) => !book.deletedAt);
      const published = active.filter((book) => book.status === 'published');

      const rows = active.map((book) => {
        const missing: string[] = [];
        if (!book.seoTitle) missing.push('عنوان SEO');
        if (!book.seoDescription) missing.push('وصف SEO');
        if (!book.shortDescription) missing.push('وصف قصير');
        if (wordCount(book.fullDescription) < 300) {
          missing.push(`وصف كامل أقل من 300 كلمة (${wordCount(book.fullDescription)})`);
        }
        if (!book.publisher) missing.push('الناشر');
        if (!book.publicationYear) missing.push('سنة النشر');
        if (!book.pageCount) missing.push('عدد الصفحات');
        if (!book.isbn) missing.push('ISBN');
        if (!book.keywords) missing.push('كلمات مفتاحية');
        if (!book.coverUrl) missing.push('غلاف');
        if (!book.pdfFileId) missing.push('ملف PDF');
        return {
          id: book.id,
          title: book.title,
          slug: book.slug,
          status: book.status,
          missing,
        };
      });

      const settings = overview.settings || {};
      const settingsMissing: string[] = [];
      if (!settings.siteName) settingsMissing.push('اسم الموقع');
      if (!settings.authorTitle) settingsMissing.push('وصف الكاتب');
      if (!settings.heroIntro) settingsMissing.push('مقدمة الصفحة الرئيسية');
      if (!settings.contactEmail && !settings.contactPhone) settingsMissing.push('بيانات تواصل (إيميل أو هاتف)');
      if (!settings.footerText) settingsMissing.push('نص الفوتر');
      if (!settings.socialLinksJson) settingsMissing.push('روابط التواصل الاجتماعي');

      const booksWithIssues = rows.filter((row) => row.missing.length > 0);
      const recommendations: string[] = [];
      if (booksWithIssues.length > 0) {
        recommendations.push(
          `أكمل بيانات ${booksWithIssues.length} كتاب فيها نواقص، وابدأ بالمنشورة لأنها اللي بتظهر في جوجل.`
        );
      }
      const missingSeo = active.filter((book) => !book.seoTitle || !book.seoDescription).length;
      if (missingSeo > 0) {
        recommendations.push(`اكتب عنوان ووصف SEO لـ${missingSeo} كتاب.`);
      }
      const missingPdf = published.filter((book) => !book.pdfFileId && (book.allowReading || book.allowDownload)).length;
      if (missingPdf > 0) {
        recommendations.push(`فيه ${missingPdf} كتاب منشور مفعّل للقراءة/التحميل بدون ملف PDF.`);
      }
      if (settingsMissing.length > 0) {
        recommendations.push(`نواقص في إعدادات الموقع: ${settingsMissing.join('، ')}.`);
      }
      if (sitemap.error) {
        recommendations.push(`تعذر التحقق من sitemap: ${sitemap.error}`);
      } else {
        recommendations.push(
          `الـsitemap فيه ${sitemap.count} رابط حيّ، والموقع فيه ${published.length} كتاب منشور.`
        );
      }

      return textResult({
        generatedAt: new Date().toISOString(),
        sitemapUrlCount: sitemap.count,
        sitemapError: sitemap.error ?? null,
        publishedBooks: published.length,
        activeBooks: active.length,
        booksWithIssues: booksWithIssues.length,
        settingsMissing,
        books: rows,
        recommendations,
      });
    })
  );

  // 16. request_reindex
  server.registerTool(
    'request_reindex',
    {
      description:
        'يبعت إشعار IndexNow لمحركات البحث (Bing/Yandex وغيرها) بالروابط اللي اتغيّرت. لو مفيش urls هيبعت كل الصفحات الأساسية + الكتب والأقسام والسلاسل المنشورة.',
      inputSchema: {
        urls: z.array(z.string().url()).optional().describe('روابط مطلوب إعادة فهرستها.'),
      },
    },
    safe(async (args) => {
      let urls = args.urls?.map((url) => url.trim()).filter(Boolean);
      if (!urls || urls.length === 0) {
        const overview = await fetchOverview();
        urls = buildReindexUrls(overview);
      }
      if (urls.length > 10_000) urls = urls.slice(0, 10_000);

      const body = {
        host: CONFIG.indexNowHost,
        key: CONFIG.indexNowKey,
        keyLocation: publicSiteUrl(`/${CONFIG.indexNowKey}.txt`),
        urlList: urls,
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      try {
        const response = await fetch('https://api.indexnow.org/indexnow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        return textResult({
          ok: response.ok,
          status: response.status,
          submittedUrls: urls.length,
          sample: urls.slice(0, 5),
          note:
            response.status === 200 || response.status === 202
              ? 'تم استلام الطلب. محركات البحث هتعيد الزحف للروابط دي خلال ساعات/أيام.'
              : 'IndexNow رجّع كود غير متوقع — راجع المفتاح والـhost.',
        });
      } catch {
        return errorResult(new ApiError(502, 'تعذر الوصول لخدمة IndexNow.'));
      } finally {
        clearTimeout(timeout);
      }
    })
  );
}

export const OWNER_GUIDE = `# دليل استخدام مساعد الموقع (MCP) — جهاد حجاج

الخدمة دي بتخلي ChatGPT يشتغل على موقع gehadhagag.com مباشرة: يضيف كتاب، يعدّل بياناته، يرفع PDF والغلاف، ينشر أو يسيب مسودة، يدير الأقسام والسلاسل والإعدادات، ويطلّع تقرير SEO.

## قاعدة صارمة: ممنوع اختراع بيانات كتاب
الوصف والبيانات لازم تجي من جهاد أو من نص الكتاب نفسه. لو حقل مش معروف، سيبه فاضي واسأل جهاد. متخترعش ناشرًا أو سنة أو ISBN أو وصفًا من دماغك.

## المسار الموصى به لإضافة كتاب
1. أنشئ الكتاب مسودة: \`create_book\` (title + shortDescription + fullDescription من نص الكتاب).
2. ارفع الغلاف: \`upload_book_cover\` (بصورة أو رابط).
3. ارفع PDF: \`upload_book_file\` (برابط Google Drive أو base64).
4. راجع: \`get_book\` وتأكد إن كل حاجة صح.
5. انشر: \`publish_book\`، وبعدها \`request_reindex\` للرابط الجديد.

## الاستيراد الجماعي
\`import_books\` بضيف صفوف كتير دفعة واحدة (مسودات افتراضيًا). بعدها أكمل الغلاف وPDF لكل كتاب بالأدوات.

## SEO
\`seo_report\` بيديك لكل كتاب الناقص فيه، وعدد روابط الـsitemap الحيّة، ونواقص الإعدادات والتوصيات.

## الحذر
- \`delete_book\` بحاجة تأكيد صريح confirm=true. الحذف النهائي للمدير العام فقط؛ استخدم soft.
- \`delete_category\` لو القسم فيه كتب استخدم targetCategoryId لنقلها.
- أي تعديل على الموقع بيظهر فورًا (الكاش بيتلغى تلقائيًا).
`;

export function registerResources(server: McpServer): void {
  server.registerResource(
    'owner-guide',
    'gehad://owner-guide',
    {
      title: 'دليل مالك الموقع (عربي)',
      description: 'دليل مختصر بالعربي لاستخدام أدوات MCP وإضافة الكتب بأمان.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: OWNER_GUIDE }],
    })
  );
}
