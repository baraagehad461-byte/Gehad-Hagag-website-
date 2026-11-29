export const BRAND = 'الكاتب جهاد حجاج';

// صفحات المؤلف الحقيقية على Goodreads. الكاتب عنده أكتر من صفحة مؤلف مكرّرة
// هناك، وربطهم كلهم في sameAs هو الإشارة اللي بتقول لجوجل إنهم نفس الشخص —
// وده مفتاح فصل الكيان عن الشخصيات التانية اللي بنفس الاسم.
export const AUTHOR_SAME_AS = [
  'https://www.goodreads.com/author/show/17093433',
  'https://www.goodreads.com/author/show/15092006',
  'https://www.goodreads.com/author/show/45066874',
  'https://archive.org/details/AAskZad-1167204',
];

export const AUTHOR_OCCUPATIONS = ['كاتب', 'صحفي', 'باحث إسلامي'];

export const HOME_TITLE = 'جهاد حجاج | كتب ومؤلفات الكاتب جهاد محمد حجاج — الموقع الرسمي';
export const HOME_DESCRIPTION =
  'الموقع الرسمي للكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج (مواليد 1967)، عضو اتحاد كتاب مصر وصاحب أكثر من مائتي كتاب للقراءة والتحميل.';

export const ABOUT_TITLE = 'سيرة الكاتب جهاد محمد حجاج';
export const ABOUT_DESCRIPTION =
  'من هو جهاد حجاج؟ كاتب صحفي ومفكر إسلامي مصري، مواليد 24 نوفمبر 1967، عضو اتحاد كتاب مصر والكتاب الأفريقيين والآسيويين، صدر أول كتبه «القدس تاج العرب» عام 2000.';

export const BOOKS_TITLE = 'مؤلفات الكاتب جهاد حجاج — قراءة وتحميل PDF';
export const BOOKS_DESCRIPTION =
  'المكتبة الرقمية الرسمية للكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج: الكتب المتاحة للقراءة أونلاين والتحميل PDF مجانًا، مرتبة حسب القسم والسلسلة، مع فهرس مؤلفاته الموثّق بالمصادر.';

export const FAQ_TITLE = 'الأسئلة الشائعة عن الكاتب جهاد حجاج';
export const FAQ_DESCRIPTION =
  'إجابات موثقة عن أبرز الأسئلة حول الكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج، نشأته ومسيرته وعضوياته الأدبية وكيفية قراءة وتحميل كتبه مجانًا.';

export const SERIES_LIST_TITLE = 'سلاسل مؤلفات الكاتب جهاد حجاج';
export const SERIES_LIST_DESCRIPTION =
  'تصفح سلاسل وموسوعات الكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج مرتبة حسب السلسلة والجزء، للقراءة أونلاين والتحميل PDF مجانًا من الموقع الرسمي.';

export const CONTACT_TITLE = 'تواصل مع الكاتب جهاد محمد حجاج';
export const CONTACT_DESCRIPTION =
  'وسائل التواصل الرسمية مع مكتب الكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج للاستفسارات وطلبات النشر والتوزيع واللقاءات الإعلامية.';

export const ARCHIVE_TITLE = 'الأرشيف الصحفي — الكاتب جهاد حجاج';
export const ARCHIVE_DESCRIPTION =
  'الأرشيف الصحفي والمقالات المختارة للكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج المنشورة في الصحف والمجلات المصرية والعربية.';

export const NOT_FOUND_TITLE = `الصفحة غير موجودة | ${BRAND}`;
export const ADMIN_TITLE = `لوحة التحكم | ${BRAND}`;

export function clipText(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor((max - 1) * 0.5) ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

function formatCategoryPrefix(name: string): string {
  const clean = name.trim();
  return /^(?:ال)?كتب\s+/.test(clean) ? clean : `كتب ${clean}`;
}

export function getCategoryTitle(name: string): string {
  return `${formatCategoryPrefix(name)} — مكتبة الكاتب جهاد حجاج`;
}

export function getCategoryDescription(name: string, dbDescription?: string | null): string {
  const fallback = `${formatCategoryPrefix(name)} للكاتب جهاد محمد حجاج، متاحة للقراءة والتحميل مجانًا من الموقع الرسمي.`;
  const cleanDb = (dbDescription || '').replace(/\s+/g, ' ').trim();
  if (!cleanDb) return fallback;
  if (cleanDb.length >= 120) return clipText(cleanDb, 160);
  const sep = /[.!؟،:]$/.test(cleanDb) ? ' ' : ' — ';
  return clipText(`${cleanDb}${sep}${fallback}`, 160);
}

export function formatBookHeading(title: string): string {
  const clean = title.trim();
  return /^كتاب\s+/.test(clean) ? clean : `كتاب ${clean}`;
}

export function getBookTitle(title: string, seoTitle?: string | null): string {
  const custom = (seoTitle || '').replace(/\s+/g, ' ').trim();
  if (custom) return custom;
  const base = `${formatBookHeading(title)} — جهاد حجاج`;
  const withSuffix = `${base} | قراءة وتحميل PDF`;
  return withSuffix.length <= 60 ? withSuffix : base;
}

export function getBookDescription(
  title: string,
  seoDescription?: string | null,
  shortDescription?: string | null
): string {
  const seo = (seoDescription || '').replace(/\s+/g, ' ').trim();
  if (seo) return clipText(seo, 160);
  const short = (shortDescription || '').replace(/\s+/g, ' ').trim();
  if (short) {
    // النبذة القصيرة لوحدها مش بتقول لمين الكتاب ولا إنه متاح PDF، والاتنين
    // داخلين في أغلب استعلامات البحث عن الكتب. لو النبذة طويلة بتحتفظ بيها.
    if (short.length >= 115) return clipText(short, 160);
    return clipText(
      `${short} — كتاب «${title.trim()}» للكاتب جهاد محمد حجاج، للقراءة أونلاين والتحميل PDF مجانًا.`,
      160
    );
  }
  return clipText(
    `كتاب «${title.trim()}» للكاتب جهاد محمد حجاج — النسخة الرسمية من موقع الكاتب، للقراءة أونلاين والتحميل PDF مجانًا.`,
    160
  );
}

export function getSeriesTitle(title: string): string {
  const clean = title.trim();
  const label = /^سلسلة\s+/.test(clean) ? clean : `سلسلة ${clean}`;
  return `${label} — الكاتب جهاد حجاج`;
}

export function getSeriesDescription(title: string, dbDescription?: string | null): string {
  const fallback = `جميع أجزاء سلسلة «${title.trim()}» للكاتب جهاد محمد حجاج — متاحة للقراءة أونلاين والتحميل PDF مجانًا من الموقع الرسمي.`;
  const cleanDb = (dbDescription || '').replace(/\s+/g, ' ').trim();
  if (!cleanDb) return clipText(fallback, 160);
  if (cleanDb.length >= 120) return clipText(cleanDb, 160);
  const sep = /[.!؟،:]$/.test(cleanDb) ? ' ' : ' — ';
  return clipText(`${cleanDb}${sep}${fallback}`, 160);
}
