import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNull,
  lte,
  ne,
  sql,
} from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminInvitations,
  analyticsEvents,
  articles,
  auditLogs,
  authorProfile,
  bookCategories,
  bookFiles,
  books,
  categories,
  newsletterSubscribers,
  series,
  seriesBooks,
  siteSettings,
  slugRedirects,
  users,
} from './schema.ts';
import { generateArabicSlug } from '../lib/arabic-utils.ts';

export interface HomepageSectionConfig {
  id: string;
  title: string;
  visible: boolean;
  order: number;
}

const DEFAULT_SECTIONS_CONFIG: HomepageSectionConfig[] = [
  { id: 'hero', title: 'القسم الترحيبي والنبذة التعريفية', visible: true, order: 1 },
  { id: 'featured_books', title: 'مؤلفات مختارة', visible: true, order: 2 },
  { id: 'latest_books', title: 'أحدث الإصدارات', visible: true, order: 3 },
  { id: 'categories', title: 'استكشف أقسام المكتبة', visible: true, order: 4 },
  { id: 'featured_series', title: 'السلاسل الموسوعية والمجموعات', visible: true, order: 5 },
  { id: 'about_author', title: 'عن الكاتب جهاد حجاج', visible: true, order: 6 },
];

const INITIAL_SUGGESTED_CATEGORIES = [
  { name: 'الكتب الإسلامية', slug: 'الكتب-الإسلامية', description: 'مؤلفات ودراسات في أصول الثقافة الإسلامية والهدي القويم.', sortOrder: 1 },
  { name: 'السيرة النبوية', slug: 'السيرة-النبوية', description: 'مؤلفات تتناول السيرة العطرة للنبي محمد ﷺ ودروسها التاريخية والتربوية.', sortOrder: 2 },
  { name: 'قصص الأنبياء', slug: 'قصص-الأنبياء', description: 'سرد موثق لقصص الأنبياء والمرسلين والعبر المستفادة من مسيرتهم.', sortOrder: 3 },
  { name: 'قصص الصحابة', slug: 'قصص-الصحابة', description: 'سير وتراجم الصحابة الكرام ومواقفهم الخالدة في التاريخ الإسلامي.', sortOrder: 4 },
  { name: 'التاريخ الإسلامي', slug: 'التاريخ-الإسلامي', description: 'قراءات وتحقيقات في محطات التاريخ الإسلامي وحضارته الممتدة.', sortOrder: 5 },
  { name: 'التاريخ العربي', slug: 'التاريخ-العربي', description: 'دراسات في تاريخ العالم العربي وتحولاته الثقافية والاجتماعية.', sortOrder: 6 },
  { name: 'الطب النبوي', slug: 'الطب-النبوي', description: 'مؤلفات تجمع بين التراث النبوي في الصحة والتوجيهات الوقائية.', sortOrder: 7 },
  { name: 'الفكر والثقافة', slug: 'الفكر-والثقافة', description: 'رؤى فكرية ومقالات ثقافية تناقش قضايا المجتمع والهوية والمعرفة.', sortOrder: 8 },
  { name: 'شخصيات إسلامية', slug: 'شخصيات-إسلامية', description: 'تراجم وسير لأبرز الأعلام والمفكرين والعلماء عبر العصور.', sortOrder: 9 },
];

let initializedDefaults = false;

export async function ensureInitialSystemDefaults() {
  if (initializedDefaults) return;
  try {
    const existingSettings = await db.select().from(siteSettings).limit(1);
    if (existingSettings.length === 0) {
      await db.insert(siteSettings).values({
        siteName: 'الكاتب جهاد حجاج',
        authorTitle: 'كاتب صحفي ومفكر إسلامي',
        heroIntro:
          'الموقع الرسمي والمكتبة الرقمية الشاملة لمؤلفات الكاتب الصحفي والمفكر الإسلامي جهاد حجاج؛ يضم إصداراته في السيرة النبوية، وقصص الأنبياء والصحابة، والتاريخ الإسلامي والعربي، والكتب التربوية والثقافية.',
        heroPrimaryCta: 'استكشف المؤلفات',
        heroSecondaryCta: 'عن الكاتب',
        contactEmail: '',
        contactPhone: '01002485679',
        contactLocation: 'مصر',
        socialLinksJson: JSON.stringify({
          facebook: '',
          twitter: '',
          youtube: '',
          telegram: '',
          whatsapp: 'https://wa.me/201002485679?s=t',
        }),
        footerText: 'جميع الحقوق محفوظة © الموقع الرسمي للكاتب جهاد حجاج.',
        sectionsConfigJson: JSON.stringify(DEFAULT_SECTIONS_CONFIG),
        defaultAllowReading: true,
        defaultAllowDownload: true,
        archivePublicEnabled: false,
      });
    }

    const existingProfile = await db.select().from(authorProfile).limit(1);
    if (existingProfile.length === 0) {
      await db.insert(authorProfile).values({
        shortBio:
          'الكاتب الصحفي والمفكر الإسلامي جهاد محمد حجاج؛ عضو المكتب الدائم للكتاب الأفريقيين والآسيويين، وعضو اتحاد كتاب مصر، وعضو اتحاد كتاب الأمم المتحدة، وعضو جمعية اللسان العربي بجامعة الدول العربية؛ صدر له أكثر من مائتي كتاب، إضافةً إلى عشرات الكتب التي ما زالت تحت الطبع.',
        fullBio:
          'الكاتب الصحفي والمفكر الإسلامي جهاد محمد حجاج\n\nولد في الرابع والعشرين من نوفمبر من عام ١٩٦٧م، والتحق بكُتّاب القرية لحفظ القرآن الكريم، مما جعله يعشق اللغة وجمال الألفاظ وتذوّق المعاني، وأثّر ذلك فيه فنبت فيه الإبداع، فأحبّ الكلمة ونظم منها أشعاراً جميلة وهو في المرحلة الابتدائية، وأخذ يواصل المسير إلى أن فاز بلقب «شاعر الغربية الأول» وهو في المرحلة الإعدادية.\n\nوبعد أن أتمّ المرحلة الثانوية التحق بلجنة النصوص بالإذاعة، وعمل مُعدّاً للبرامج بالإذاعة ثم بالتليفزيون، ثم عمل محرراً بجريدة «أخبار الغربية» ثم بجريدة «اللواء العربي». ثم واصل مسيرته في التأليف إلى أن صدر له عشرات الكتب، أولها كتاب «القدس تاج العرب» عام ٢٠٠٠م.\n\nالتحق باتحاد كتاب مصر تحت عضوية رقم ٢٥١٣ بإجماع لجنة التصويت، ثم التحق بالمكتب الدائم للكتاب الأفريقيين والآسيويين بعضوية رقم ٤٣٤٣ بموافقة أكثر من ثلاثين دولة على جودة أعماله، ثم التحق باتحاد كتاب الأمم المتحدة بإجماع الاتحادات الدولية التابعة له، وهو عضو جمعية اللسان العربي بجامعة الدول العربية.\n\nوما زال العطاء مستمراً إلى أن صدر له أكثر من مائتي كتاب، بالإضافة إلى عشرات الكتب التي ما زالت تحت الطبع، وله العديد من الأفكار التي تصلح لأي أمة أو دولة في أي عصر أو زمان.',
        literaryBackground:
          'بدأت موهبته الأدبية منذ المرحلة الابتدائية بنظم الشعر وتذوّق جماليات اللغة العربية بعد حفظه القرآن الكريم في كُتّاب القرية، وفاز بلقب «شاعر الغربية الأول» في المرحلة الإعدادية، وانطلقت مؤلفاته بكتاب «القدس تاج العرب» عام ٢٠٠٠م لتتجاوز مائتي كتاب منشور وعشرات الكتب تحت الطبع.',
        journalisticBackground:
          'التحق بلجنة النصوص بالإذاعة بعد إتمام المرحلة الثانوية، وعمل مُعدّاً للبرامج بالإذاعة ثم بالتليفزيون، كما عمل محرراً صحفياً بجريدة «أخبار الغربية» ثم بجريدة «اللواء العربي»، وشارك في هيئات أدبية وثقافية عربية ودولية.',
        milestonesJson: JSON.stringify([
          {
            year: '٢٤ نوفمبر ١٩٦٧م',
            title: 'الميلاد والنشأة القرآنية',
            description:
              'ولد في الرابع والعشرين من نوفمبر عام ١٩٦٧م، والتحق بكُتّاب القرية لحفظ القرآن الكريم مما رسّخ عشقه للغة العربية وتذوّق معانيها.',
          },
          {
            year: 'المرحلة الابتدائية والإعدادية',
            title: 'الموهبة الشعرية ولقب «شاعر الغربية الأول»',
            description:
              'نظم الشعر في المرحلة الابتدائية وواصل إبداعه حتى فاز بلقب «شاعر الغربية الأول» في المرحلة الإعدادية.',
          },
          {
            year: 'بعد المرحلة الثانوية',
            title: 'العمل الإذاعي والتليفزيوني والصحفي',
            description:
              'التحق بلجنة النصوص بالإذاعة، وعمل مُعدّاً للبرامج بالإذاعة ثم بالتليفزيون، ومحرراً بجريدة «أخبار الغربية» ثم بجريدة «اللواء العربي».',
          },
          {
            year: '٢٠٠٠م — حتى الآن',
            title: 'مسيرة التأليف والعضويات الدولية',
            description:
              'بدأها بإصدار كتاب «القدس تاج العرب» عام ٢٠٠٠م، واستمر العطاء ليتجاوز مائتي كتاب منشور، إلى جانب عضوياته في اتحاد كتاب مصر والكتاب الأفريقيين والآسيويين واتحاد كتاب الأمم المتحدة وجمعية اللسان العربي.',
          },
        ]),
        achievementsJson: JSON.stringify([
          'عضو اتحاد كتاب مصر (عضوية رقم ٢٥١٣ بإجماع لجنة التصويت)',
          'عضو المكتب الدائم للكتاب الأفريقيين والآسيويين (عضوية رقم ٤٣٤٣ بموافقة أكثر من ثلاثين دولة على جودة أعماله)',
          'عضو اتحاد كتاب الأمم المتحدة (بإجماع الاتحادات الدولية التابعة له)',
          'عضو جمعية اللسان العربي بجامعة الدول العربية',
          'الفوز بلقب «شاعر الغربية الأول» في المرحلة الإعدادية',
          'إصدار أكثر من مائتي كتاب بدءاً من كتاب «القدس تاج العرب» عام ٢٠٠٠م، إضافة إلى عشرات الكتب تحت الطبع',
        ]),
        mediaGalleryJson: JSON.stringify([]),
      });
    }

    const existingCats = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(categories);
    if ((existingCats[0]?.count ?? 0) === 0) {
      for (const cat of INITIAL_SUGGESTED_CATEGORIES) {
        await db
          .insert(categories)
          .values({
            name: cat.name,
            slug: cat.slug,
            description: cat.description,
            sortOrder: cat.sortOrder,
            isVisible: true,
            isArchived: false,
          })
          .onConflictDoNothing();
      }
    }

    initializedDefaults = true;
  } catch (error) {
    console.error('Failed to ensure initial system defaults:', error);
    throw new Error('تعذر تهيئة الإعدادات الأولية لقاعدة البيانات.', { cause: error });
  }
}

export async function logAuditAction(params: {
  actorUid?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid || null,
      actorEmail: params.actorEmail || null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      details: params.details || null,
    });
  } catch (error) {
    console.error('Failed to record audit log:', error);
  }
}

export async function getPublicBootstrapData() {
  try {
    await ensureInitialSystemDefaults();

    // `full_description` is intentionally NOT selected: the public bootstrap is
    // fetched by every anonymous visitor, the listing/cards/SEO never need the
    // long description, and it is loaded on demand from
    // GET /api/public/books/:slug when a visitor opens a book detail page.
    const { fullDescription: _omittedFullDescription, ...publicBookColumns } =
      getTableColumns(books);

    const [settingsRows, profileRows, allCats, allSeries, publishedBooks, bookCatRows, seriesBookRows] =
      await Promise.all([
        db.select().from(siteSettings).limit(1),
        db.select().from(authorProfile).limit(1),
        db
          .select()
          .from(categories)
          .where(and(eq(categories.isVisible, true), eq(categories.isArchived, false)))
          .orderBy(asc(categories.sortOrder), asc(categories.id)),
        db
          .select()
          .from(series)
          .where(eq(series.isVisible, true))
          .orderBy(asc(series.sortOrder), asc(series.id)),
        db
          .select(publicBookColumns)
          .from(books)
          .where(and(eq(books.status, 'published'), isNull(books.deletedAt)))
          .orderBy(desc(books.publicationYear), desc(books.createdAt)),
        db.select().from(bookCategories),
        db.select().from(seriesBooks).orderBy(asc(seriesBooks.volumeNumber)),
      ]);

    const publishedBookIds = new Set(publishedBooks.map((b) => b.id));
    const catMap = new Map(allCats.map((c) => [c.id, c]));
    const seriesMap = new Map(allSeries.map((s) => [s.id, s]));

    const enrichedBooks = publishedBooks.map((book) => {
      const catIds = bookCatRows
        .filter((bc) => bc.bookId === book.id && catMap.has(bc.categoryId))
        .map((bc) => bc.categoryId);
      const bookCats = catIds.map((id) => catMap.get(id)!).filter(Boolean);

      const sLinks = seriesBookRows
        .filter((sb) => sb.bookId === book.id && seriesMap.has(sb.seriesId))
        .map((sb) => ({
          seriesId: sb.seriesId,
          seriesTitle: seriesMap.get(sb.seriesId)!.title,
          seriesSlug: seriesMap.get(sb.seriesId)!.slug,
          volumeNumber: sb.volumeNumber,
        }));

      return {
        ...book,
        categories: bookCats,
        seriesLinks: sLinks,
      };
    });

    const enrichedCategories = allCats.map((cat) => {
      const bookCount = bookCatRows.filter(
        (bc) => bc.categoryId === cat.id && publishedBookIds.has(bc.bookId)
      ).length;
      return { ...cat, bookCount };
    });

    const enrichedSeries = allSeries.map((s) => {
      const volumes = seriesBookRows
        .filter((sb) => sb.seriesId === s.id && publishedBookIds.has(sb.bookId))
        .sort((a, b) => a.volumeNumber - b.volumeNumber)
        .map((sb) => {
          const b = enrichedBooks.find((eb) => eb.id === sb.bookId);
          return b ? { ...b, volumeNumber: sb.volumeNumber } : null;
        })
        .filter(Boolean);
      return {
        ...s,
        bookCount: volumes.length,
        volumes,
      };
    });

    const settings = settingsRows[0];
    let publicArticles: typeof articles.$inferSelect[] = [];
    if (settings?.archivePublicEnabled) {
      publicArticles = await db
        .select()
        .from(articles)
        .where(and(eq(articles.status, 'published'), isNull(articles.deletedAt)))
        .orderBy(desc(articles.publicationDate), desc(articles.createdAt));
    }

    return {
      settings,
      authorProfile: profileRows[0],
      categories: enrichedCategories,
      series: enrichedSeries,
      books: enrichedBooks,
      articles: publicArticles,
    };
  } catch (error) {
    console.error('Failed to load public bootstrap data:', error);
    throw new Error('تعذر تحميل بيانات الموقع حالياً.', { cause: error });
  }
}

export function getPublicBookSearchDescriptions() {
  return db
    .select({ id: books.id, description: books.fullDescription })
    .from(books)
    .where(and(eq(books.status, 'published'), isNull(books.deletedAt)));
}

/**
 * Public book detail lookup: only published, non-deleted books are visible.
 * Returns the full record (including `fullDescription`, which the bootstrap
 * payload deliberately omits) enriched with its visible categories and series.
 */
export async function getPublicBookBySlug(slug: string) {
  try {
    const normalizedSlug = String(slug || '').trim();
    if (!normalizedSlug) return null;

    const [book] = await db
      .select()
      .from(books)
      .where(
        and(
          eq(books.slug, normalizedSlug),
          eq(books.status, 'published'),
          isNull(books.deletedAt)
        )
      )
      .limit(1);
    if (!book) return null;

    const [categoryLinks, seriesLinks] = await Promise.all([
      db.select().from(bookCategories).where(eq(bookCategories.bookId, book.id)),
      db
        .select()
        .from(seriesBooks)
        .where(eq(seriesBooks.bookId, book.id))
        .orderBy(asc(seriesBooks.volumeNumber)),
    ]);

    const categoryIds = categoryLinks.map((link) => link.categoryId);
    const seriesIds = seriesLinks.map((link) => link.seriesId);

    const [visibleCategories, visibleSeries] = await Promise.all([
      categoryIds.length
        ? db
            .select()
            .from(categories)
            .where(
              and(
                inArray(categories.id, categoryIds),
                eq(categories.isVisible, true),
                eq(categories.isArchived, false)
              )
            )
            .orderBy(asc(categories.sortOrder), asc(categories.id))
        : Promise.resolve([]),
      seriesIds.length
        ? db.select().from(series).where(and(inArray(series.id, seriesIds), eq(series.isVisible, true)))
        : Promise.resolve([]),
    ]);

    const seriesMap = new Map(visibleSeries.map((s) => [s.id, s]));

    return {
      ...book,
      categories: visibleCategories,
      seriesLinks: seriesLinks
        .filter((link) => seriesMap.has(link.seriesId))
        .map((link) => ({
          seriesId: link.seriesId,
          seriesTitle: seriesMap.get(link.seriesId)!.title,
          seriesSlug: seriesMap.get(link.seriesId)!.slug,
          volumeNumber: link.volumeNumber,
        })),
    };
  } catch (error) {
    console.error('Failed to load public book detail:', error);
    throw new Error('تعذر تحميل تفاصيل الكتاب حالياً.', { cause: error });
  }
}

export async function resolvePublicSlugRedirect(entityType: string, slug: string) {
  try {
    const redirects = await db
      .select()
      .from(slugRedirects)
      .where(and(eq(slugRedirects.entityType, entityType), eq(slugRedirects.oldSlug, slug)))
      .orderBy(desc(slugRedirects.createdAt))
      .limit(1);
    return redirects[0]?.newSlug || null;
  } catch (error) {
    console.error('Failed to check slug redirect:', error);
    return null;
  }
}

export async function getAdminCompleteData(role: string) {
  const canManageUsers = role === 'super_admin';
  const canManageNewsletter = canManageUsers || role === 'admin';
  try {
    await ensureInitialSystemDefaults();

    const [
      settingsRows,
      profileRows,
      allBooks,
      allCats,
      allSeries,
      allBookCats,
      allSeriesBooks,
      allFiles,
      allArticles,
      allUsers,
      allInvitations,
      recentAuditLogs,
      allSubscribers,
    ] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(authorProfile).limit(1),
      db.select().from(books).orderBy(desc(books.updatedAt), desc(books.id)),
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db.select().from(series).orderBy(asc(series.sortOrder), asc(series.id)),
      db.select().from(bookCategories),
      db.select().from(seriesBooks).orderBy(asc(seriesBooks.volumeNumber)),
      db.select().from(bookFiles).orderBy(desc(bookFiles.createdAt)),
      db.select().from(articles).orderBy(desc(articles.updatedAt), desc(articles.id)),
      canManageUsers ? db.select().from(users).orderBy(asc(users.id)) : Promise.resolve([]),
      canManageUsers ? db.select().from(adminInvitations).orderBy(desc(adminInvitations.createdAt)) : Promise.resolve([]),
      canManageUsers ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50) : Promise.resolve([]),
      canManageNewsletter ? db.select().from(newsletterSubscribers).orderBy(desc(newsletterSubscribers.createdAt)) : Promise.resolve([]),
    ]);

    const fileMap = new Map(allFiles.map((f) => [f.id, f]));

    const enrichedBooks = allBooks.map((book) => {
      const categoryIds = allBookCats
        .filter((bc) => bc.bookId === book.id)
        .map((bc) => bc.categoryId);
      const seriesAssignments = allSeriesBooks
        .filter((sb) => sb.bookId === book.id)
        .map((sb) => ({ seriesId: sb.seriesId, volumeNumber: sb.volumeNumber }));
      const pdfFile = book.pdfFileId ? fileMap.get(book.pdfFileId) || null : null;

      return {
        ...book,
        categoryIds,
        seriesAssignments,
        pdfFile,
      };
    });

    const activeBookIds = new Set(
      allBooks.filter((b) => !b.deletedAt).map((b) => b.id)
    );

    const enrichedCategories = allCats.map((cat) => ({
      ...cat,
      bookCount: allBookCats.filter(
        (bc) => bc.categoryId === cat.id && activeBookIds.has(bc.bookId)
      ).length,
    }));

    const enrichedSeries = allSeries.map((s) => {
      const items = allSeriesBooks
        .filter((sb) => sb.seriesId === s.id && activeBookIds.has(sb.bookId))
        .sort((a, b) => a.volumeNumber - b.volumeNumber);
      return {
        ...s,
        bookCount: items.length,
        volumes: items,
      };
    });

    // Content warnings for the dashboard overview
    const warnings: Array<{ id: string; message: string; severity: 'warning' | 'info' }> = [];
    const activeBooks = enrichedBooks.filter((b) => !b.deletedAt);
    const publishedWithoutCover = activeBooks.filter(
      (b) => b.status === 'published' && !b.coverUrl
    );
    if (publishedWithoutCover.length > 0) {
      warnings.push({
        id: 'missing_covers',
        message: `يوجد ${publishedWithoutCover.length} كتاب منشور بدون صورة غلاف.`,
        severity: 'warning',
      });
    }
    const readingEnabledWithoutPdf = activeBooks.filter(
      (b) => b.status === 'published' && (b.allowReading || b.allowDownload) && !b.pdfFileId
    );
    if (readingEnabledWithoutPdf.length > 0) {
      warnings.push({
        id: 'missing_pdfs',
        message: `يوجد ${readingEnabledWithoutPdf.length} كتاب منشور مفعّل للقراءة أو التحميل ولكن لم يُرفع له ملف PDF بعد.`,
        severity: 'warning',
      });
    }
    const uncategorizedBooks = activeBooks.filter((b) => b.categoryIds.length === 0);
    if (uncategorizedBooks.length > 0) {
      warnings.push({
        id: 'uncategorized',
        message: `يوجد ${uncategorizedBooks.length} كتاب غير مصنف ضمن أي قسم.`,
        severity: 'info',
      });
    }

    return {
      settings: settingsRows[0],
      authorProfile: profileRows[0],
      books: enrichedBooks,
      categories: enrichedCategories,
      series: enrichedSeries,
      articles: allArticles.filter((a) => !a.deletedAt),
      deletedArticles: allArticles.filter((a) => Boolean(a.deletedAt)),
      users: allUsers,
      invitations: allInvitations,
      auditLogs: recentAuditLogs,
      newsletterSubscribers: allSubscribers,
      warnings,
    };
  } catch (error) {
    console.error('Failed to load admin complete data:', error);
    throw new Error('تعذر تحميل بيانات لوحة التحكم.', { cause: error });
  }
}

export async function ensureUniqueBookSlug(desiredSlug: string, excludeBookId?: number): Promise<string> {
  const baseSlug = generateArabicSlug(desiredSlug, 'كتاب');
  let candidate = baseSlug;
  let counter = 2;
  while (true) {
    const existing = await db
      .select({ id: books.id })
      .from(books)
      .where(eq(books.slug, candidate))
      .limit(1);
    if (existing.length === 0 || (excludeBookId && existing[0].id === excludeBookId)) {
      return candidate;
    }
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

export async function saveBookRecord(
  input: {
    id?: number;
    title: string;
    subtitle?: string | null;
    slug?: string | null;
    shortDescription?: string | null;
    fullDescription?: string | null;
    publicationYear?: number | null;
    publisher?: string | null;
    pageCount?: number | null;
    isbn?: string | null;
    keywords?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    status?: string;
    isFeatured?: boolean;
    featuredPriority?: number;
    allowReading?: boolean;
    allowDownload?: boolean;
    coverUrl?: string | null;
    pdfFileId?: number | null;
    categoryIds?: number[];
    seriesAssignments?: Array<{ seriesId: number; volumeNumber: number }>;
  },
  actor: { uid: string; email: string }
) {
  try {
    const rawSlug = input.slug?.trim() || input.title;
    const uniqueSlug = await ensureUniqueBookSlug(rawSlug, input.id);

    let savedBookId = input.id;

    if (input.id) {
      const existing = await db
        .select()
        .from(books)
        .where(eq(books.id, input.id))
        .limit(1);

      if (existing.length === 0) {
        throw new Error('الكتاب المطلوب تعديله غير موجود.');
      }

      if (existing[0].slug !== uniqueSlug) {
        await db.insert(slugRedirects).values({
          entityType: 'book',
          oldSlug: existing[0].slug,
          newSlug: uniqueSlug,
        });
      }

      await db
        .update(books)
        .set({
          title: input.title.trim(),
          subtitle: input.subtitle?.trim() || null,
          slug: uniqueSlug,
          shortDescription: input.shortDescription?.trim() || null,
          fullDescription: input.fullDescription?.trim() || null,
          publicationYear: input.publicationYear || null,
          publisher: input.publisher?.trim() || null,
          pageCount: input.pageCount || null,
          isbn: input.isbn?.trim() || null,
          keywords: input.keywords?.trim() || null,
          seoTitle: input.seoTitle?.trim() || null,
          seoDescription: input.seoDescription?.trim() || null,
          status: input.status || 'draft',
          isFeatured: Boolean(input.isFeatured),
          featuredPriority: Number(input.featuredPriority ?? 0),
          allowReading: input.allowReading !== undefined ? Boolean(input.allowReading) : true,
          allowDownload: input.allowDownload !== undefined ? Boolean(input.allowDownload) : true,
          coverUrl: input.coverUrl !== undefined ? input.coverUrl : existing[0].coverUrl,
          pdfFileId: input.pdfFileId !== undefined ? input.pdfFileId : existing[0].pdfFileId,
          updatedAt: new Date(),
        })
        .where(eq(books.id, input.id));

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'تحديث بيانات كتاب',
        entityType: 'book',
        entityId: input.id,
        details: `تم تحديث الكتاب: ${input.title}`,
      });
    } else {
      const inserted = await db
        .insert(books)
        .values({
          title: input.title.trim(),
          subtitle: input.subtitle?.trim() || null,
          slug: uniqueSlug,
          shortDescription: input.shortDescription?.trim() || null,
          fullDescription: input.fullDescription?.trim() || null,
          publicationYear: input.publicationYear || null,
          publisher: input.publisher?.trim() || null,
          pageCount: input.pageCount || null,
          isbn: input.isbn?.trim() || null,
          keywords: input.keywords?.trim() || null,
          seoTitle: input.seoTitle?.trim() || null,
          seoDescription: input.seoDescription?.trim() || null,
          status: input.status || 'draft',
          isFeatured: Boolean(input.isFeatured),
          featuredPriority: Number(input.featuredPriority ?? 0),
          allowReading: input.allowReading !== undefined ? Boolean(input.allowReading) : true,
          allowDownload: input.allowDownload !== undefined ? Boolean(input.allowDownload) : true,
          coverUrl: input.coverUrl || null,
          pdfFileId: input.pdfFileId || null,
        })
        .returning();

      savedBookId = inserted[0].id;

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'إضافة كتاب جديد',
        entityType: 'book',
        entityId: savedBookId,
        details: `تم إنشاء الكتاب: ${input.title}`,
      });
    }

    if (savedBookId && input.categoryIds !== undefined) {
      await db.delete(bookCategories).where(eq(bookCategories.bookId, savedBookId));
      const uniqueCatIds = Array.from(new Set(input.categoryIds)).filter(Boolean);
      if (uniqueCatIds.length > 0) {
        await db.insert(bookCategories).values(
          uniqueCatIds.map((categoryId) => ({
            bookId: savedBookId!,
            categoryId,
          }))
        );
      }
    }

    if (savedBookId && input.seriesAssignments !== undefined) {
      await db.delete(seriesBooks).where(eq(seriesBooks.bookId, savedBookId));
      const validSeries = input.seriesAssignments.filter((sa) => sa.seriesId > 0);
      if (validSeries.length > 0) {
        await db.insert(seriesBooks).values(
          validSeries.map((sa) => ({
            seriesId: sa.seriesId,
            bookId: savedBookId!,
            volumeNumber: Number(sa.volumeNumber || 1),
          }))
        );
      }
    }

    return savedBookId;
  } catch (error) {
    console.error('Failed to save book record:', error);
    throw new Error('حدث خطأ أثناء حفظ بيانات الكتاب.', { cause: error });
  }
}

export async function softDeleteOrRestoreBook(
  bookId: number,
  action: 'soft_delete' | 'restore' | 'permanent_delete',
  actor: { uid: string; email: string }
) {
  try {
    const existing = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (existing.length === 0) {
      throw new Error('الكتاب غير موجود.');
    }

    if (action === 'soft_delete') {
      await db
        .update(books)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(books.id, bookId));
      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'حذف ناعم لكتاب',
        entityType: 'book',
        entityId: bookId,
        details: `تم نقل الكتاب إلى سلة المحذوفات: ${existing[0].title}`,
      });
    } else if (action === 'restore') {
      await db
        .update(books)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(eq(books.id, bookId));
      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'استعادة كتاب محذوف',
        entityType: 'book',
        entityId: bookId,
        details: `تم استعادة الكتاب: ${existing[0].title}`,
      });
    } else if (action === 'permanent_delete') {
      await db.delete(bookCategories).where(eq(bookCategories.bookId, bookId));
      await db.delete(seriesBooks).where(eq(seriesBooks.bookId, bookId));
      await db.delete(books).where(eq(books.id, bookId));
      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'حذف نهائي لكتاب',
        entityType: 'book',
        entityId: bookId,
        details: `تم الحذف النهائي للكتاب: ${existing[0].title}`,
      });
    }
  } catch (error) {
    console.error('Failed book delete/restore:', error);
    throw new Error('تعذر تنفيذ العملية على الكتاب.', { cause: error });
  }
}

export async function bulkUpdateBooks(
  bookIds: number[],
  operation: 'publish' | 'draft' | 'archive' | 'soft_delete' | 'restore',
  actor: { uid: string; email: string }
) {
  try {
    if (!bookIds.length) return;
    if (operation === 'soft_delete') {
      await db
        .update(books)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(inArray(books.id, bookIds));
    } else if (operation === 'restore') {
      await db
        .update(books)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(inArray(books.id, bookIds));
    } else {
      await db
        .update(books)
        .set({ status: operation === 'publish' ? 'published' : operation, updatedAt: new Date() })
        .where(inArray(books.id, bookIds));
    }

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: `عملية جماعية على الكتب (${operation})`,
      entityType: 'book',
      details: `شملت العملية ${bookIds.length} كتاب.`,
    });
  } catch (error) {
    console.error('Failed bulk update on books:', error);
    throw new Error('تعذر تنفيذ العملية الجماعية على الكتب.', { cause: error });
  }
}

export async function recordUploadedFile(params: {
  bookId?: number | null;
  fileType: 'pdf' | 'cover' | 'archive';
  originalName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByUid: string;
}) {
  try {
    const inserted = await db
      .insert(bookFiles)
      .values({
        bookId: params.bookId || null,
        fileType: params.fileType,
        originalName: params.originalName,
        storageKey: params.storageKey,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        uploadedByUid: params.uploadedByUid,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to record uploaded file:', error);
    throw new Error('تعذر تسجيل بيانات الملف المرفوع.', { cause: error });
  }
}

export async function getBookFileById(fileId: number) {
  try {
    const rows = await db
      .select()
      .from(bookFiles)
      .where(eq(bookFiles.id, fileId))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Failed to fetch book file:', error);
    throw new Error('تعذر جلب معلومات الملف.', { cause: error });
  }
}

export async function getBookById(bookId: number) {
  try {
    const rows = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Failed to fetch book by id:', error);
    throw new Error('تعذر جلب بيانات الكتاب.', { cause: error });
  }
}

export async function saveCategoryRecord(
  input: {
    id?: number;
    name: string;
    slug?: string;
    description?: string | null;
    parentId?: number | null;
    sortOrder?: number;
    isVisible?: boolean;
    isArchived?: boolean;
  },
  actor: { uid: string; email: string }
) {
  try {
    const baseSlug = generateArabicSlug(input.slug?.trim() || input.name, 'قسم');
    if (input.id) {
      await db
        .update(categories)
        .set({
          name: input.name.trim(),
          slug: baseSlug,
          description: input.description?.trim() || null,
          parentId: input.parentId || null,
          sortOrder: Number(input.sortOrder ?? 0),
          isVisible: input.isVisible !== undefined ? Boolean(input.isVisible) : true,
          isArchived: input.isArchived !== undefined ? Boolean(input.isArchived) : false,
          updatedAt: new Date(),
        })
        .where(eq(categories.id, input.id));

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'تعديل تصنيف',
        entityType: 'category',
        entityId: input.id,
        details: `تم تحديث التصنيف: ${input.name}`,
      });
      return input.id;
    } else {
      const inserted = await db
        .insert(categories)
        .values({
          name: input.name.trim(),
          slug: baseSlug,
          description: input.description?.trim() || null,
          parentId: input.parentId || null,
          sortOrder: Number(input.sortOrder ?? 0),
          isVisible: input.isVisible !== undefined ? Boolean(input.isVisible) : true,
          isArchived: Boolean(input.isArchived),
        })
        .returning();

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'إضافة تصنيف جديد',
        entityType: 'category',
        entityId: inserted[0].id,
        details: `تم إنشاء التصنيف: ${input.name}`,
      });
      return inserted[0].id;
    }
  } catch (error) {
    console.error('Failed to save category:', error);
    throw new Error('تعذر حفظ بيانات التصنيف (تأكد من عدم تكرار الاسم أو الرابط).', {
      cause: error,
    });
  }
}

export async function mergeOrDeleteCategory(
  sourceCategoryId: number,
  targetCategoryId: number | null,
  actor: { uid: string; email: string }
) {
  try {
    if (targetCategoryId && targetCategoryId !== sourceCategoryId) {
      const existingLinks = await db
        .select()
        .from(bookCategories)
        .where(eq(bookCategories.categoryId, sourceCategoryId));

      for (const link of existingLinks) {
        const alreadyHasTarget = await db
          .select()
          .from(bookCategories)
          .where(
            and(
              eq(bookCategories.bookId, link.bookId),
              eq(bookCategories.categoryId, targetCategoryId)
            )
          )
          .limit(1);

        if (alreadyHasTarget.length === 0) {
          await db.insert(bookCategories).values({
            bookId: link.bookId,
            categoryId: targetCategoryId,
          });
        }
      }
    }

    await db.delete(bookCategories).where(eq(bookCategories.categoryId, sourceCategoryId));
    await db
      .update(categories)
      .set({ parentId: null })
      .where(eq(categories.parentId, sourceCategoryId));
    await db.delete(categories).where(eq(categories.id, sourceCategoryId));

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: targetCategoryId ? 'دمج وحذف تصنيف' : 'حذف تصنيف',
      entityType: 'category',
      entityId: sourceCategoryId,
      details: targetCategoryId
        ? `تم نقل الكتب إلى التصنيف رقم ${targetCategoryId} وحذف التصنيف السابق.`
        : 'تم حذف التصنيف.',
    });
  } catch (error) {
    console.error('Failed to merge/delete category:', error);
    throw new Error('تعذر حذف أو دمج التصنيف.', { cause: error });
  }
}

export async function saveSeriesRecord(
  input: {
    id?: number;
    title: string;
    slug?: string;
    description?: string | null;
    coverUrl?: string | null;
    isVisible?: boolean;
    isFeatured?: boolean;
    sortOrder?: number;
    volumes?: Array<{ bookId: number; volumeNumber: number }>;
  },
  actor: { uid: string; email: string }
) {
  try {
    const baseSlug = generateArabicSlug(input.slug?.trim() || input.title, 'سلسلة');
    let seriesId = input.id;

    if (input.id) {
      await db
        .update(series)
        .set({
          title: input.title.trim(),
          slug: baseSlug,
          description: input.description?.trim() || null,
          coverUrl: input.coverUrl !== undefined ? input.coverUrl : undefined,
          isVisible: input.isVisible !== undefined ? Boolean(input.isVisible) : true,
          isFeatured: Boolean(input.isFeatured),
          sortOrder: Number(input.sortOrder ?? 0),
          updatedAt: new Date(),
        })
        .where(eq(series.id, input.id));

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'تحديث سلسلة كتب',
        entityType: 'series',
        entityId: input.id,
        details: `تم تحديث السلسلة: ${input.title}`,
      });
    } else {
      const inserted = await db
        .insert(series)
        .values({
          title: input.title.trim(),
          slug: baseSlug,
          description: input.description?.trim() || null,
          coverUrl: input.coverUrl || null,
          isVisible: input.isVisible !== undefined ? Boolean(input.isVisible) : true,
          isFeatured: Boolean(input.isFeatured),
          sortOrder: Number(input.sortOrder ?? 0),
        })
        .returning();

      seriesId = inserted[0].id;

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'إنشاء سلسلة كتب جديدة',
        entityType: 'series',
        entityId: seriesId,
        details: `تم إنشاء السلسلة: ${input.title}`,
      });
    }

    if (seriesId && input.volumes !== undefined) {
      await db.delete(seriesBooks).where(eq(seriesBooks.seriesId, seriesId));
      const validVolumes = input.volumes.filter((v) => v.bookId > 0);
      if (validVolumes.length > 0) {
        await db.insert(seriesBooks).values(
          validVolumes.map((v, idx) => ({
            seriesId: seriesId!,
            bookId: v.bookId,
            volumeNumber: Number(v.volumeNumber || idx + 1),
          }))
        );
      }
    }

    return seriesId;
  } catch (error) {
    console.error('Failed to save series:', error);
    throw new Error('تعذر حفظ بيانات السلسلة.', { cause: error });
  }
}

export async function deleteSeriesRecord(seriesId: number, actor: { uid: string; email: string }) {
  try {
    await db.delete(seriesBooks).where(eq(seriesBooks.seriesId, seriesId));
    await db.delete(series).where(eq(series.id, seriesId));
    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'حذف سلسلة كتب',
      entityType: 'series',
      entityId: seriesId,
    });
  } catch (error) {
    console.error('Failed to delete series:', error);
    throw new Error('تعذر حذف السلسلة.', { cause: error });
  }
}

export async function updateSiteSettingsRecord(
  input: Partial<typeof siteSettings.$inferInsert>,
  actor: { uid: string; email: string }
) {
  try {
    await ensureInitialSystemDefaults();
    const existing = await db.select().from(siteSettings).limit(1);
    const id = existing[0].id;

    const updated = await db
      .update(siteSettings)
      .set({
        siteName: input.siteName?.trim() || 'الكاتب جهاد حجاج',
        authorTitle: input.authorTitle?.trim() || 'كاتب صحفي ومفكر إسلامي',
        heroIntro: input.heroIntro ?? existing[0].heroIntro,
        heroPrimaryCta: input.heroPrimaryCta?.trim() || 'استكشف المؤلفات',
        heroSecondaryCta: input.heroSecondaryCta?.trim() || 'عن الكاتب',
        portraitUrl: input.portraitUrl !== undefined ? input.portraitUrl : existing[0].portraitUrl,
        contactEmail: input.contactEmail ?? existing[0].contactEmail,
        contactPhone: input.contactPhone ?? existing[0].contactPhone,
        contactLocation: input.contactLocation ?? existing[0].contactLocation,
        socialLinksJson: input.socialLinksJson ?? existing[0].socialLinksJson,
        footerText: input.footerText ?? existing[0].footerText,
        sectionsConfigJson: input.sectionsConfigJson ?? existing[0].sectionsConfigJson,
        defaultAllowReading:
          input.defaultAllowReading !== undefined
            ? Boolean(input.defaultAllowReading)
            : existing[0].defaultAllowReading,
        defaultAllowDownload:
          input.defaultAllowDownload !== undefined
            ? Boolean(input.defaultAllowDownload)
            : existing[0].defaultAllowDownload,
        archivePublicEnabled:
          input.archivePublicEnabled !== undefined
            ? Boolean(input.archivePublicEnabled)
            : existing[0].archivePublicEnabled,
        umamiWebsiteId:
          input.umamiWebsiteId !== undefined ? input.umamiWebsiteId : existing[0].umamiWebsiteId,
        umamiScriptUrl:
          input.umamiScriptUrl !== undefined ? input.umamiScriptUrl : existing[0].umamiScriptUrl,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, id))
      .returning();

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'تحديث إعدادات الموقع والصفحة الرئيسية',
      entityType: 'site_settings',
      entityId: id,
    });

    return updated[0];
  } catch (error) {
    console.error('Failed to update site settings:', error);
    throw new Error('تعذر حفظ إعدادات الموقع.', { cause: error });
  }
}

export async function updateAuthorProfileRecord(
  input: Partial<typeof authorProfile.$inferInsert>,
  actor: { uid: string; email: string }
) {
  try {
    await ensureInitialSystemDefaults();
    const existing = await db.select().from(authorProfile).limit(1);
    const id = existing[0].id;

    const updated = await db
      .update(authorProfile)
      .set({
        shortBio: input.shortBio ?? existing[0].shortBio,
        fullBio: input.fullBio ?? existing[0].fullBio,
        portraitUrl: input.portraitUrl !== undefined ? input.portraitUrl : existing[0].portraitUrl,
        literaryBackground: input.literaryBackground ?? existing[0].literaryBackground,
        journalisticBackground: input.journalisticBackground ?? existing[0].journalisticBackground,
        milestonesJson: input.milestonesJson ?? existing[0].milestonesJson,
        achievementsJson: input.achievementsJson ?? existing[0].achievementsJson,
        mediaGalleryJson: input.mediaGalleryJson ?? existing[0].mediaGalleryJson,
        updatedAt: new Date(),
      })
      .where(eq(authorProfile.id, id))
      .returning();

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'تحديث السيرة الذاتية للكاتب',
      entityType: 'author_profile',
      entityId: id,
    });

    return updated[0];
  } catch (error) {
    console.error('Failed to update author profile:', error);
    throw new Error('تعذر حفظ السيرة الذاتية.', { cause: error });
  }
}

export async function saveArticleRecord(
  input: {
    id?: number;
    title: string;
    slug?: string;
    publicationName?: string | null;
    publicationDate?: string | null;
    body?: string | null;
    scannedImageUrl?: string | null;
    pdfUrl?: string | null;
    externalSourceUrl?: string | null;
    status?: string;
  },
  actor: { uid: string; email: string }
) {
  try {
    const baseSlug = generateArabicSlug(input.slug?.trim() || input.title, 'مقال');
    if (input.id) {
      await db
        .update(articles)
        .set({
          title: input.title.trim(),
          slug: baseSlug,
          publicationName: input.publicationName?.trim() || null,
          publicationDate: input.publicationDate?.trim() || null,
          body: input.body?.trim() || null,
          scannedImageUrl: input.scannedImageUrl || null,
          pdfUrl: input.pdfUrl || null,
          externalSourceUrl: input.externalSourceUrl?.trim() || null,
          status: input.status || 'draft',
          updatedAt: new Date(),
        })
        .where(eq(articles.id, input.id));

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'تحديث مادة أرشيفية/مقال صحفي',
        entityType: 'article',
        entityId: input.id,
        details: input.title,
      });
      return input.id;
    } else {
      const inserted = await db
        .insert(articles)
        .values({
          title: input.title.trim(),
          slug: `${baseSlug}-${Date.now().toString().slice(-4)}`,
          publicationName: input.publicationName?.trim() || null,
          publicationDate: input.publicationDate?.trim() || null,
          body: input.body?.trim() || null,
          scannedImageUrl: input.scannedImageUrl || null,
          pdfUrl: input.pdfUrl || null,
          externalSourceUrl: input.externalSourceUrl?.trim() || null,
          status: input.status || 'draft',
        })
        .returning();

      await logAuditAction({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'إضافة مادة أرشيفية/مقال صحفي',
        entityType: 'article',
        entityId: inserted[0].id,
        details: input.title,
      });
      return inserted[0].id;
    }
  } catch (error) {
    console.error('Failed to save article:', error);
    throw new Error('تعذر حفظ المقال الأرشيفي.', { cause: error });
  }
}

export async function deleteArticleRecord(articleId: number, actor: { uid: string; email: string }) {
  try {
    await db
      .update(articles)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(articles.id, articleId));
    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'حذف مقال أرشيفي',
      entityType: 'article',
      entityId: articleId,
    });
  } catch (error) {
    console.error('Failed to delete article:', error);
    throw new Error('تعذر حذف المقال الأرشيفي.', { cause: error });
  }
}

export async function recordAnalyticsEvent(input: {
  eventType: 'page_view' | 'book_view' | 'reader_open' | 'book_download';
  path?: string;
  bookId?: number | null;
  categoryId?: number | null;
  seriesId?: number | null;
  sessionId?: string;
  visitorHash?: string;
  referrer?: string;
  deviceType?: string;
  country?: string;
}) {
  try {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    // Deduplicate identical event within 30 minutes for the same session
    if (input.sessionId) {
      const conditions = [
        eq(analyticsEvents.sessionId, input.sessionId),
        eq(analyticsEvents.eventType, input.eventType),
        gte(analyticsEvents.createdAt, thirtyMinutesAgo),
      ];
      if (input.bookId) {
        conditions.push(eq(analyticsEvents.bookId, input.bookId));
      } else if (input.path) {
        conditions.push(eq(analyticsEvents.path, input.path));
      }

      const recentDuplicate = await db
        .select({ id: analyticsEvents.id })
        .from(analyticsEvents)
        .where(and(...conditions))
        .limit(1);

      if (recentDuplicate.length > 0) {
        return { deduplicated: true };
      }
    }

    await db.insert(analyticsEvents).values({
      eventType: input.eventType,
      path: input.path || '/',
      bookId: input.bookId || null,
      categoryId: input.categoryId || null,
      seriesId: input.seriesId || null,
      sessionId: input.sessionId || 'anonymous',
      visitorHash: input.visitorHash || 'anonymous',
      referrer: input.referrer || 'مباشر',
      deviceType: input.deviceType || 'سطح مكتب',
      country: input.country || 'مصر',
    });

    if (input.bookId) {
      if (input.eventType === 'book_view') {
        await db
          .update(books)
          .set({ viewCount: sql`${books.viewCount} + 1` })
          .where(eq(books.id, input.bookId));
      } else if (input.eventType === 'reader_open') {
        await db
          .update(books)
          .set({ readerOpenCount: sql`${books.readerOpenCount} + 1` })
          .where(eq(books.id, input.bookId));
      } else if (input.eventType === 'book_download') {
        await db
          .update(books)
          .set({ downloadCount: sql`${books.downloadCount} + 1` })
          .where(eq(books.id, input.bookId));
      }
    }

    return { deduplicated: false };
  } catch (error) {
    console.error('Failed to record analytics event:', error);
    return { error: true };
  }
}

export async function getAnalyticsReport(params: {
  period: 'today' | '7d' | '30d' | '12m' | 'all' | 'custom';
  from?: string;
  to?: string;
}) {
  try {
    const now = new Date();
    let startDate: Date | null = null;
    let endDate: Date | null = null;

    if (params.period === 'today') {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (params.period === '7d') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (params.period === '30d') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (params.period === '12m') {
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    } else if (params.period === 'custom') {
      if (params.from) startDate = new Date(params.from);
      if (params.to) {
        endDate = new Date(params.to);
        endDate.setHours(23, 59, 59, 999);
      }
    }

    const conditions = [];
    if (startDate && !Number.isNaN(startDate.getTime())) {
      conditions.push(gte(analyticsEvents.createdAt, startDate));
    }
    if (endDate && !Number.isNaN(endDate.getTime())) {
      conditions.push(lte(analyticsEvents.createdAt, endDate));
    }

    const events =
      conditions.length > 0
        ? await db
            .select()
            .from(analyticsEvents)
            .where(and(...conditions))
            .orderBy(asc(analyticsEvents.createdAt))
        : await db.select().from(analyticsEvents).orderBy(asc(analyticsEvents.createdAt));

    const allBooks = await db.select().from(books).where(isNull(books.deletedAt));
    const bookMap = new Map(allBooks.map((b) => [b.id, b]));

    const uniqueVisitors = new Set(events.map((e) => e.visitorHash).filter(Boolean)).size;
    const uniqueSessions = new Set(events.map((e) => e.sessionId).filter(Boolean)).size;
    const pageViews = events.filter(
      (e) => e.eventType === 'page_view' || e.eventType === 'book_view'
    ).length;
    const bookDetailViews = events.filter((e) => e.eventType === 'book_view').length;
    const readerOpens = events.filter((e) => e.eventType === 'reader_open').length;
    const downloadClicks = events.filter((e) => e.eventType === 'book_download').length;

    // Group by day for trend chart
    const dailyMap = new Map<
      string,
      { date: string; views: number; readerOpens: number; downloads: number; visitors: Set<string> }
    >();
    for (const ev of events) {
      const dayKey = ev.createdAt.toISOString().slice(0, 10);
      if (!dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, {
          date: dayKey,
          views: 0,
          readerOpens: 0,
          downloads: 0,
          visitors: new Set(),
        });
      }
      const entry = dailyMap.get(dayKey)!;
      if (ev.visitorHash) entry.visitors.add(ev.visitorHash);
      if (ev.eventType === 'page_view' || ev.eventType === 'book_view') entry.views += 1;
      if (ev.eventType === 'reader_open') entry.readerOpens += 1;
      if (ev.eventType === 'book_download') entry.downloads += 1;
    }

    const dailyTrends = Array.from(dailyMap.values()).map((d) => ({
      date: d.date,
      views: d.views,
      readerOpens: d.readerOpens,
      downloads: d.downloads,
      uniqueVisitors: d.visitors.size,
    }));

    // Book breakdown within period
    const bookStatsMap = new Map<
      number,
      { bookId: number; title: string; views: number; readerOpens: number; downloads: number }
    >();

    for (const b of allBooks) {
      bookStatsMap.set(b.id, {
        bookId: b.id,
        title: b.title,
        views: 0,
        readerOpens: 0,
        downloads: 0,
      });
    }

    for (const ev of events) {
      if (ev.bookId && bookMap.has(ev.bookId)) {
        const st = bookStatsMap.get(ev.bookId)!;
        if (ev.eventType === 'book_view') st.views += 1;
        if (ev.eventType === 'reader_open') st.readerOpens += 1;
        if (ev.eventType === 'book_download') st.downloads += 1;
      }
    }

    const rankedBooks = Array.from(bookStatsMap.values()).sort(
      (a, b) => b.views + b.readerOpens + b.downloads - (a.views + a.readerOpens + a.downloads)
    );

    // Top pages, devices, referrers, countries
    const countBy = (items: string[]) => {
      const m = new Map<string, number>();
      for (const item of items) {
        const k = item || 'غير معروف';
        m.set(k, (m.get(k) || 0) + 1);
      }
      return Array.from(m.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count);
    };

    const topPages = countBy(
      events
        .filter((e) => e.eventType === 'page_view' || e.eventType === 'book_view')
        .map((e) => e.path || '/')
    ).slice(0, 10);

    const devices = countBy(events.map((e) => e.deviceType || 'سطح مكتب'));
    const referrers = countBy(events.map((e) => e.referrer || 'مباشر')).slice(0, 8);
    const countries = countBy(events.map((e) => e.country || 'مصر')).slice(0, 8);

    return {
      summary: {
        uniqueVisitors,
        uniqueSessions,
        pageViews,
        bookDetailViews,
        readerOpens,
        downloadClicks,
        totalEvents: events.length,
      },
      dailyTrends,
      rankedBooks,
      topPages,
      devices,
      referrers,
      countries,
    };
  } catch (error) {
    console.error('Failed to build analytics report:', error);
    throw new Error('تعذر استخراج تقرير التحليلات.', { cause: error });
  }
}

export async function manageAdminInvitation(
  input: { email: string; role: 'super_admin' | 'admin' | 'editor' },
  actor: { uid: string; email: string }
) {
  try {
    const cleanEmail = input.email.trim().toLowerCase();
    // Check if user already exists
    const existingUser = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (existingUser.length > 0) {
      await db
        .update(users)
        .set({ role: input.role, isActive: true, updatedAt: new Date() })
        .where(eq(users.id, existingUser[0].id));
    } else {
      await db
        .insert(adminInvitations)
        .values({
          email: cleanEmail,
          role: input.role,
          invitedByEmail: actor.email,
        })
        .onConflictDoUpdate({
          target: adminInvitations.email,
          set: { role: input.role, invitedByEmail: actor.email },
        });
    }

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'منح صلاحية / دعوة مدير',
      entityType: 'user',
      details: `البريد: ${cleanEmail} — الصلاحية: ${input.role}`,
    });
  } catch (error) {
    console.error('Failed to invite admin:', error);
    throw new Error('تعذر حفظ دعوة المدير.', { cause: error });
  }
}

export async function updateAdminUserStatus(
  targetUserId: number,
  updates: { role?: 'super_admin' | 'admin' | 'editor' | 'visitor'; isActive?: boolean },
  actor: { uid: string; email: string }
) {
  try {
    const target = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (target.length === 0) throw new Error('المستخدم غير موجود.');

    // Prevent removing the last active super_admin
    if (
      target[0].role === 'super_admin' &&
      ((updates.role && updates.role !== 'super_admin') || updates.isActive === false)
    ) {
      const otherSuperAdmins = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(
          and(
            eq(users.role, 'super_admin'),
            eq(users.isActive, true),
            ne(users.id, targetUserId)
          )
        );
      if ((otherSuperAdmins[0]?.count ?? 0) === 0) {
        throw new Error('لا يمكن إلغاء صلاحية المدير العام الوحيد في النظام.');
      }
    }

    await db
      .update(users)
      .set({
        role: updates.role ?? target[0].role,
        isActive: updates.isActive !== undefined ? updates.isActive : target[0].isActive,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId));

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'تحديث صلاحية/حالة مستخدم',
      entityType: 'user',
      entityId: targetUserId,
      details: `المستخدم: ${target[0].email}`,
    });
  } catch (error: any) {
    console.error('Failed to update admin user:', error);
    throw new Error(error.message || 'تعذر تحديث صلاحيات المستخدم.', { cause: error });
  }
}

export async function exportDatabaseBackupJson() {
  try {
    const [
      settingsData,
      profileData,
      categoriesData,
      seriesData,
      booksData,
      bookCategoriesData,
      seriesBooksData,
      articlesData,
      subscribersData,
    ] = await Promise.all([
      db.select().from(siteSettings),
      db.select().from(authorProfile),
      db.select().from(categories),
      db.select().from(series),
      db.select().from(books),
      db.select().from(bookCategories),
      db.select().from(seriesBooks),
      db.select().from(articles),
      db.select().from(newsletterSubscribers),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      platform: 'الكاتب جهاد حجاج — نسخة احتياطية كاملة للمحتوى',
      version: '1.0',
      data: {
        siteSettings: settingsData,
        authorProfile: profileData,
        categories: categoriesData,
        series: seriesData,
        books: booksData,
        bookCategories: bookCategoriesData,
        seriesBooks: seriesBooksData,
        articles: articlesData,
        newsletterSubscribers: subscribersData,
      },
    };
  } catch (error) {
    console.error('Failed to export backup:', error);
    throw new Error('تعذر تصدير النسخة الاحتياطية.', { cause: error });
  }
}

export async function subscribeToNewsletter(input: {
  email: string;
  name?: string | null;
  sourcePath?: string | null;
}) {
  try {
    const cleanEmail = input.email.trim().toLowerCase();
    const cleanName = input.name?.trim() ? input.name.trim().slice(0, 120) : null;
    const cleanSourcePath = input.sourcePath?.trim() ? input.sourcePath.trim().slice(0, 200) : '/';

    const existing = await db
      .select()
      .from(newsletterSubscribers)
      .where(eq(newsletterSubscribers.email, cleanEmail))
      .limit(1);

    if (existing.length > 0) {
      const subscriber = existing[0];
      if (subscriber.status === 'active') {
        return {
          status: 'already_subscribed' as const,
          message: 'هذا البريد الإلكتروني مشترك بالفعل في القائمة البريدية.',
          subscriber,
        };
      }

      const [reactivated] = await db
        .update(newsletterSubscribers)
        .set({
          status: 'active',
          name: cleanName ?? subscriber.name,
          sourcePath: cleanSourcePath,
          updatedAt: new Date(),
        })
        .where(eq(newsletterSubscribers.id, subscriber.id))
        .returning();

      return {
        status: 'resubscribed' as const,
        message: 'تمت إعادة تفعيل اشتراكك في القائمة البريدية بنجاح.',
        subscriber: reactivated,
      };
    }

    const [created] = await db
      .insert(newsletterSubscribers)
      .values({
        email: cleanEmail,
        name: cleanName,
        status: 'active',
        sourcePath: cleanSourcePath,
      })
      .returning();

    return {
      status: 'subscribed' as const,
      message: 'تم اشتراكك بنجاح! ستصلك تنبيهات أحدث إصدارات الكاتب جهاد حجاج.',
      subscriber: created,
    };
  } catch (error) {
    console.error('Failed to subscribe to newsletter:', error);
    throw new Error('تعذر تسجيل الاشتراك في القائمة البريدية حالياً.', { cause: error });
  }
}

export async function listNewsletterSubscribers() {
  try {
    return await db
      .select()
      .from(newsletterSubscribers)
      .orderBy(desc(newsletterSubscribers.createdAt));
  } catch (error) {
    console.error('Failed to list newsletter subscribers:', error);
    throw new Error('تعذر جلب قائمة المشتركين.', { cause: error });
  }
}

export async function updateNewsletterSubscriberStatus(
  id: number,
  status: 'active' | 'unsubscribed',
  actor: { uid: string; email: string }
) {
  try {
    const [updated] = await db
      .update(newsletterSubscribers)
      .set({ status, updatedAt: new Date() })
      .where(eq(newsletterSubscribers.id, id))
      .returning();

    if (!updated) {
      throw new Error('المشترك غير موجود.');
    }

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: status === 'active' ? 'تفعيل مشترك بريدياً' : 'إلغاء اشتراك بريدياً',
      entityType: 'newsletter_subscriber',
      entityId: id,
      details: `البريد: ${updated.email}`,
    });

    return updated;
  } catch (error: any) {
    console.error('Failed to update newsletter subscriber:', error);
    throw new Error(error.message || 'تعذر تحديث حالة المشترك.', { cause: error });
  }
}

export async function deleteNewsletterSubscriber(
  id: number,
  actor: { uid: string; email: string }
) {
  try {
    const [deleted] = await db
      .delete(newsletterSubscribers)
      .where(eq(newsletterSubscribers.id, id))
      .returning();

    if (!deleted) {
      throw new Error('المشترك غير موجود.');
    }

    await logAuditAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'حذف مشترك من القائمة البريدية',
      entityType: 'newsletter_subscriber',
      entityId: id,
      details: `البريد: ${deleted.email}`,
    });
  } catch (error: any) {
    console.error('Failed to delete newsletter subscriber:', error);
    throw new Error(error.message || 'تعذر حذف المشترك.', { cause: error });
  }
}
