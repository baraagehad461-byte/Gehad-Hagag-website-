// Server-rendered <head> and crawlable content for every public page.
//
// The site is a single-page app: without this, Google sees one generic title for
// every URL until it runs JavaScript, and Facebook/WhatsApp/Telegram link previews
// (which never run JavaScript) show the same card for every book. Every page
// request is rewritten here (see vercel.ts). We fetch the built index.html once,
// inject per-page title, description, canonical, Open Graph, JSON-LD, initial
// bootstrap payload, and the same text the app renders (React replaces it on
// mount), and let the CDN cache it.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildFaqItems } from '../src/lib/faq.js';
import {
  BIBLIOGRAPHY_DESCRIPTION,
  BIBLIOGRAPHY_ENTRIES,
  BIBLIOGRAPHY_INTRO,
  BIBLIOGRAPHY_METHOD,
  BIBLIOGRAPHY_TITLE,
} from '../src/lib/bibliography.js';
import {
  ABOUT_DESCRIPTION,
  ABOUT_TITLE,
  ADMIN_TITLE,
  ARCHIVE_DESCRIPTION,
  ARCHIVE_TITLE,
  AUTHOR_OCCUPATIONS,
  AUTHOR_SAME_AS,
  BOOKS_DESCRIPTION,
  BOOKS_TITLE,
  BRAND,
  CONTACT_DESCRIPTION,
  CONTACT_TITLE,
  FAQ_DESCRIPTION,
  FAQ_TITLE,
  HOME_DESCRIPTION,
  HOME_TITLE,
  NOT_FOUND_TITLE,
  SERIES_LIST_DESCRIPTION,
  SERIES_LIST_TITLE,
  clipText,
  formatBookHeading,
  getBookDescription,
  getBookTitle,
  getCategoryDescription,
  getCategoryTitle,
  getSeriesDescription,
  getSeriesTitle,
} from '../src/lib/seo.js';

type Json = Record<string, any>;

const API = (process.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');
const CONFIGURED_SITE = (process.env.SITE_URL || '').replace(/\/+$/, '');

// Covers live on the API service. When the API origin is configured, vercel.ts
// proxies /uploads/* so images are served from the site's own host instead of a
// raw sslip.io address — same-origin images are what Google Images and social
// crawlers expect on an official author site.
const UPLOADS_SAME_ORIGIN = Boolean(API);

let template: { html: string; at: number } | null = null;
let bootstrap: { data: Json; at: number } | null = null;

const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

const clip = (text: string, max = 300) => clipText(text, max);

const parseJson = <T,>(raw: unknown, fallback: T): T => {
  try {
    return typeof raw === 'string' && raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

async function getTemplate(site: string): Promise<string> {
  if (template && Date.now() - template.at < 10 * 60_000) return template.html;
  let html: string;
  try {
    // Bundled with the function via `includeFiles` in vercel.ts.
    html = await readFile(join(process.cwd(), 'dist', 'app-shell.html'), 'utf8');
  } catch {
    const res = await fetch(`${site}/app-shell.html`);
    if (!res.ok) throw new Error(`app-shell.html ${res.status}`);
    html = await res.text();
  }
  template = { html, at: Date.now() };
  return html;
}

async function getBootstrap(): Promise<Json> {
  if (bootstrap && Date.now() - bootstrap.at < 60_000) return bootstrap.data;
  const res = await fetch(`${API}/api/public/bootstrap`);
  if (!res.ok) throw new Error(`bootstrap ${res.status}`);
  bootstrap = { data: await res.json(), at: Date.now() };
  return bootstrap.data;
}

async function getBook(slug: string): Promise<Json | null> {
  const res = await fetch(`${API}/api/public/books/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`book ${res.status}`);
  return (await res.json()).book ?? null;
}

async function resolveBookRedirect(slug: string): Promise<string | null> {
  try {
    const res = await fetch(`${API}/api/public/redirect?type=book&slug=${encodeURIComponent(slug)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const next = typeof data?.newSlug === 'string' ? data.newSlug.trim() : '';
    return next && next !== slug ? next : null;
  } catch {
    return null;
  }
}

const absolute = (site: string, url: string | null | undefined) => {
  if (!url) return null;
  try {
    const onApi =
      url.startsWith('/api/') || (url.startsWith('/uploads/') && !UPLOADS_SAME_ORIGIN);
    return new URL(url, onApi ? API : site).href;
  } catch {
    return null;
  }
};

interface Page {
  status: number;
  redirectTo?: string;
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
  ogType?: string;
  ogBook?: { author?: string; isbn?: string; releaseDate?: string; tags?: string[] };
  citation?: {
    title: string;
    author: string;
    publisher?: string;
    year?: string;
    isbn?: string;
    pages?: string;
  };
  image?: string | null;
  schema: Json[];
  body: string;
  bootstrapData?: Json | null;
}

const bookLink = (b: Json) =>
  `<li><a href="/book/${encodeURIComponent(b.slug)}">${esc(b.title)}</a>${
    b.shortDescription ? ` — ${esc(clip(b.shortDescription, 160))}` : ''
  }</li>`;

// مفتاح الترتيب الأبجدي العربي: بيتجاهل «ال» التعريف والتشكيل ويوحّد الهمزات،
// لأن فهرس الكتب العربي بيترتب على الحرف الأساسي مش على شكل الهمزة.
const alphaKey = (title: string): string => {
  const normalized = title
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/^[\s"'«»]+/, '')
    .replace(/^(?:ال|أل|إل)\s*/, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
  const first = normalized.charAt(0);
  return /[\u0621-\u064A]/.test(first) ? first : '#';
};

const nav = `<nav aria-label="روابط الموقع"><ul>
<li><a href="/">الرئيسية</a></li>
<li><a href="/books">المكتبة الرقمية</a></li>
<li><a href="/bibliography">فهرس المؤلفات</a></li>
<li><a href="/series">السلاسل</a></li>
<li><a href="/about">عن الكاتب</a></li>
<li><a href="/faq">أسئلة شائعة</a></li>
<li><a href="/contact">تواصل معنا</a></li>
</ul></nav>`;

async function buildPage(path: string, site: string): Promise<Page> {
  if (path === '/admin' || path.startsWith('/admin/')) {
    return {
      status: 200,
      title: ADMIN_TITLE,
      description: HOME_DESCRIPTION,
      path: '/admin',
      noIndex: true,
      schema: [],
      body: '',
      bootstrapData: null,
    };
  }

  const data = await getBootstrap();
  const settings = data.settings || {};
  const author = data.authorProfile || {};
  const books: Json[] = data.books || [];
  const categories: Json[] = (data.categories || []).filter((c: Json) => c.isVisible !== false && !c.isArchived);
  const series: Json[] = data.series || [];

  const social = parseJson<Record<string, string>>(settings.socialLinksJson, {});
  const sameAs = Array.from(
    new Set([
      ...Object.entries(social)
        .filter(([key, val]) => {
          if (key === 'whatsapp' || key === 'phone' || key === 'tel') return false;
          if (typeof val !== 'string') return false;
          const v = val.trim();
          if (!/^https?:\/\//.test(v)) return false;
          if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\b/i.test(v)) return false;
          return true;
        })
        .map(([, val]) => val.trim()),
      ...AUTHOR_SAME_AS,
    ])
  );

  const portrait = absolute(site, author.portraitUrl || settings.portraitUrl);
  const person: Json = {
    '@type': 'Person',
    '@id': `${site}/#author`,
    name: 'جهاد محمد حجاج',
    alternateName: ['جهاد حجاج', 'الكاتب جهاد حجاج', 'Gehad Hagag', 'Gehad Mohamed Hagag'],
    honorificPrefix: 'الكاتب',
    jobTitle: settings.authorTitle || 'كاتب صحفي ومفكر إسلامي',
    birthDate: '1967-11-24',
    disambiguatingDescription:
      'كاتب صحفي ومفكر إسلامي مصري، مواليد 24 نوفمبر 1967، مؤلف أكثر من مائتي كتاب في السيرة النبوية والتاريخ الإسلامي، وعضو اتحاد كتاب مصر.',
    description: author.shortBio ? clip(author.shortBio, 400) : undefined,
    url: `${site}/`,
    mainEntityOfPage: `${site}/about`,
    nationality: { '@type': 'Country', name: 'مصر' },
    knowsLanguage: 'ar',
    hasOccupation: AUTHOR_OCCUPATIONS.map((name) => ({ '@type': 'Occupation', name })),
    memberOf: [
      { '@type': 'Organization', name: 'اتحاد كتاب مصر' },
      { '@type': 'Organization', name: 'المكتب الدائم للكتاب الأفريقيين والآسيويين' },
      { '@type': 'Organization', name: 'اتحاد كتاب الأمم المتحدة' },
      { '@type': 'Organization', name: 'جمعية اللسان العربي بجامعة الدول العربية' },
    ],
    ...(categories.length ? { knowsAbout: categories.map((c) => c.name) } : {}),
    ...(portrait ? { image: portrait } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
  const website: Json = {
    '@type': 'WebSite',
    '@id': `${site}/#website`,
    url: `${site}/`,
    name: settings.siteName || BRAND,
    alternateName: ['جهاد حجاج', 'موقع الكاتب جهاد حجاج'],
    inLanguage: 'ar',
    publisher: { '@id': `${site}/#author` },
  };
  const crumbs = (items: Array<[string, string]>): Json => ({
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: `${site}${p}`,
    })),
  });
  const base = [person, website];

  if (path === '/') {
    const featured = [...books].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, 24);
    // Home shows a short, honest slice of the documented bibliography so a crawler
    // landing on the front page immediately sees titles, publishers and years —
    // the exact facts AI answers quote — instead of only a hero paragraph.
    const homeHighlights = BIBLIOGRAPHY_ENTRIES.filter((e) => e.publisher || e.year).slice(0, 8);
    const BOOKS_HOME_LIST = homeHighlights.length
      ? `<h2>من المؤلفات الموثّقة</h2><ul>${homeHighlights
          .map((e) => {
            const meta = [e.publisher, e.year].filter(Boolean).join(' — ');
            return `<li>«${esc(e.title)}»${meta ? ` — ${esc(meta)}` : ''}${
              e.slug ? ` — <a href="/book/${encodeURIComponent(e.slug)}">متاح على الموقع</a>` : ''
            }</li>`;
          })
          .join('')}</ul><p>هذه نماذج من المؤلفات الموثّقة بالمصادر، والقائمة الكاملة في <a href="/bibliography">فهرس المؤلفات</a>.</p>`
      : '';
    const homeFaq = buildFaqItems(categories.map((c) => c.name)).slice(0, 4);
    const HOME_FAQ_BLOCK = homeFaq.length
      ? `<h2>أسئلة شائعة</h2>${homeFaq
          .map(
            (item) =>
              `<p><strong>${esc(item.question)}</strong><br />${esc(clip(item.answer, 280))}</p>`
          )
          .join('')}<p><a href="/faq">كل الأسئلة الشائعة عن الكاتب ومؤلفاته</a></p>`
      : '';
    return {
      status: 200,
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      path: '/',
      ogType: 'website',
      image: portrait,
      schema: [
        ...base,
        {
          '@type': 'WebPage',
          '@id': `${site}/#webpage`,
          url: `${site}/`,
          name: HOME_TITLE,
          about: { '@id': `${site}/#author` },
          isPartOf: { '@id': `${site}/#website` },
          inLanguage: 'ar',
        },
      ],
      body: `<h1>الكاتب جهاد محمد حجاج</h1><p>${esc(settings.heroIntro || HOME_DESCRIPTION)}</p>${
        author.shortBio ? `<p>${esc(clip(author.shortBio, 500))}</p>` : ''
      }<h2>المكتبة الرقمية الرسمية</h2><p>هذا هو الموقع الرسمي للكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج، وفيه تُنشر مؤلفاته تدريجيًا للقراءة أونلاين والتحميل بصيغة PDF مجانًا، مع بيانات كل كتاب كاملة: دار النشر وسنة الإصدار وعدد الصفحات والرقم الدولي المعياري ISBN. وإلى جانب الكتب المتاحة، يضم الموقع <a href="/bibliography">فهرسًا موثّقًا للمؤلفات</a> يعرض العناوين ودور النشر وسنوات الإصدار كما وردت في المصادر، و<a href="/about">سيرة كاملة للكاتب</a>، و<a href="/faq">إجابات عن الأسئلة الشائعة</a> حول المؤلفات وطريقة القراءة والتحميل.</p>${
        BOOKS_HOME_LIST
      }${featured.length ? `<h2>الكتب المتاحة الآن للقراءة والتحميل</h2><ul>${featured.map(bookLink).join('')}</ul>` : ''}${
        categories.length
          ? `<h2>أقسام المكتبة</h2><ul>${categories
              .map(
                (c) =>
                  `<li><a href="/category/${encodeURIComponent(c.slug)}"${
                    Number(c.bookCount) > 0 ? '' : ' rel="nofollow"'
                  }>${esc(c.name)}</a>${
                    Number(c.bookCount) > 0 ? ` — ${esc(c.bookCount)} كتاب متاح` : ''
                  }</li>`
              )
              .join('')}</ul>`
          : ''
      }${HOME_FAQ_BLOCK}<h2>الاقتباس والتوثيق</h2><p>الاسم المعتمد في الاقتباس: «جهاد محمد حجاج» أو «الكاتب جهاد حجاج». الموقع الرسمي: <a href="${site}/">gehadhagag.com</a>، وفيه بيانات كل كتاب موثّقة (الناشر والسنة وعدد الصفحات وISBN) يمكن الرجوع إليها عند التوثيق.</p>`,
      bootstrapData: data,
    };
  }

  if (path === '/books') {
    const countText =
      books.length === 1
        ? 'كتاب واحد متاح'
        : books.length === 2
          ? 'كتابان متاحان'
          : books.length <= 10
            ? `${books.length} كتب متاحة`
            : `${books.length} كتابًا متاحًا`;
    const pendingTitles = BIBLIOGRAPHY_ENTRIES.filter((entry) => !entry.slug).slice(0, 12);
    const groups = new Map<string, Json[]>();
    for (const b of [...books].sort((x, y) => String(x.title).localeCompare(String(y.title), 'ar'))) {
      const key = alphaKey(String(b.title));
      groups.set(key, [...(groups.get(key) || []), b]);
    }
    const groupedBody = [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'ar'))
      .map(
        ([letter, items]) =>
          `<h3>${esc(letter)}</h3><ul>${items.map(bookLink).join('')}</ul>`
      )
      .join('');
    return {
      status: 200,
      title: BOOKS_TITLE,
      description: BOOKS_DESCRIPTION,
      path: '/books',
      schema: [
        ...base,
        {
          '@type': 'CollectionPage',
          '@id': `${site}/books#webpage`,
          url: `${site}/books`,
          name: 'مؤلفات الكاتب جهاد حجاج',
          description: BOOKS_DESCRIPTION,
          isPartOf: { '@id': `${site}/#website` },
          about: { '@id': `${site}/#author` },
          inLanguage: 'ar',
          ...(books.length
            ? {
                mainEntity: {
                  '@type': 'ItemList',
                  numberOfItems: books.length,
                  itemListElement: books.map((b, i) => ({
                    '@type': 'ListItem',
                    position: i + 1,
                    url: `${site}/book/${encodeURIComponent(b.slug)}`,
                    name: b.title,
                  })),
                },
              }
            : {}),
        },
        crumbs([['الرئيسية', '/'], ['المؤلفات', '/books']]),
      ],
      body: `<h1>مؤلفات الكاتب جهاد حجاج</h1><p>هذه هي المكتبة الرقمية الرسمية للكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج، وتُنشر فيها مؤلفاته تدريجيًا للقراءة أونلاين والتحميل بصيغة PDF مجانًا. المتاح الآن للقراءة والتحميل: ${countText}. الفهرس الكامل للمؤلفات الموثّقة بالمصادر ودور النشر موجود في <a href="/bibliography">فهرس المؤلفات</a>.</p>${
        categories.length
          ? `<p>تتوزع المؤلفات على أقسام: ${categories
              .map((c) => esc(c.name))
              .join('، ')}، ويمكن تصفح كل قسم من صفحته.</p>`
          : ''
      }${books.length ? `<h2>الكتب المتاحة الآن</h2>${groupedBody}` : '<p>لم تُنشر كتب رقمية بعد. تابع <a href="/bibliography">فهرس المؤلفات</a> للتعرف على الإصدارات الموثّقة.</p>'}${
        categories.length
          ? `<h2>أقسام المكتبة</h2><ul>${categories
              .map(
                (c) =>
                  `<li><a href="/category/${encodeURIComponent(c.slug)}"${
                    Number(c.bookCount) > 0 ? '' : ' rel="nofollow"'
                  }>${esc(c.name)}</a>${
                    Number(c.bookCount) > 0 ? ` (${esc(c.bookCount)} كتاب)` : ''
                  }</li>`
              )
              .join('')}</ul>`
          : ''
      }${pendingTitles.length
        ? `<h2>مؤلفات موثّقة قيد النشر الرقمي</h2><p>هذه عناوين موثّقة من مؤلفات الكاتب جهاد محمد حجاج لم تُنشر نسخها الرقمية على الموقع بعد، وبياناتها (دار النشر وسنة الإصدار) مذكورة كما وردت في المصادر:</p><ul>${pendingTitles
            .map((entry) => {
              const meta = [entry.publisher, entry.year].filter(Boolean).join(' — ');
              return `<li>«${esc(entry.title)}»${meta ? ` — ${esc(meta)}` : ''}</li>`;
            })
            .join('')}</ul><p>راجع <a href="/bibliography">فهرس المؤلفات الموثّق</a> للقائمة الكاملة ومصدر كل عنوان.</p>`
        : ''
      }<h2>عن المؤلف</h2><p>${esc(clip(author.shortBio || '', 400) || 'الكاتب جهاد محمد حجاج، كاتب صحفي ومفكر إسلامي مصري، عضو اتحاد كتاب مصر.')} <a href="/about">السيرة الكاملة</a>.</p>`,
      bootstrapData: data,
    };
  }

  const category = path.match(/^\/category\/([^/]+)$/);
  if (category) {
    let slug = category[1];
    try {
      slug = decodeURIComponent(category[1]);
    } catch {
      return notFound(base, path, data);
    }
    const cat = categories.find((c) => c.slug === slug);
    if (!cat) return notFound(base, path, data);
    const inCat = books.filter(
      (b) => (b.categories || []).some((c: Json) => c.slug === slug) || (b.categoryIds || []).includes(cat.id)
    );
    const catPath = `/category/${encodeURIComponent(slug)}`;
    const emptyCategory = inCat.length === 0;
    const catIntro = inCat.length
      ? `${cat.description ? `${esc(cat.description)} ` : ''}يضم هذا القسم حاليًا ${inCat.length === 1 ? 'كتابًا واحدًا' : inCat.length === 2 ? 'كتابين' : `${inCat.length} كتب`} من مؤلفات الكاتب الصحفي والمفكر الإسلامي جهاد محمد حجاج، متاحة للقراءة أونلاين والتحميل PDF مجانًا من الموقع الرسمي.`
      : `لم تُنشر بعد نسخ رقمية في قسم «${esc(cat.name)}». يعمل الموقع على نشر مؤلفات الكاتب جهاد محمد حجاج تدريجيًا، ويمكن الآن تصفح <a href="/books">الكتب المتاحة</a> أو <a href="/bibliography">فهرس المؤلفات الموثّق</a> بالمصادر ودور النشر.`;
    return {
      status: 200,
      title: getCategoryTitle(cat.name),
      description: getCategoryDescription(cat.name, cat.description),
      path: catPath,
      noIndex: emptyCategory,
      schema: [
        ...base,
        {
          '@type': 'CollectionPage',
          '@id': `${site}${catPath}#webpage`,
          url: `${site}${catPath}`,
          name: cat.name,
          isPartOf: { '@id': `${site}/#website` },
          about: { '@id': `${site}/#author` },
          inLanguage: 'ar',
          ...(inCat.length
            ? {
                mainEntity: {
                  '@type': 'ItemList',
                  numberOfItems: inCat.length,
                  itemListElement: inCat.map((b, i) => ({
                    '@type': 'ListItem',
                    position: i + 1,
                    url: `${site}/book/${encodeURIComponent(b.slug)}`,
                    name: b.title,
                  })),
                },
              }
            : {}),
        },
        crumbs([['الرئيسية', '/'], ['المؤلفات', '/books'], [cat.name, catPath]]),
      ],
      body: `<h1>${esc(cat.name)}</h1><p>${catIntro}</p>${
        inCat.length
          ? `<h2>كتب قسم ${esc(cat.name)}</h2><ul>${inCat.map(bookLink).join('')}</ul><p><a href="/bibliography">فهرس كل مؤلفات الكاتب</a></p>`
          : ''
      }`,
      bootstrapData: data,
    };
  }

  const bookMatch = path.match(/^\/book\/([^/]+)$/);
  if (bookMatch) {
    let slug = bookMatch[1];
    try {
      slug = decodeURIComponent(bookMatch[1]);
    } catch {
      return notFound(base, path, data);
    }
    const book = (await getBook(slug)) || null;
    if (!book) {
      const newSlug = await resolveBookRedirect(slug);
      if (newSlug) {
        return {
          status: 301,
          redirectTo: `${site}/book/${encodeURIComponent(newSlug)}`,
          title: '',
          description: '',
          path: `/book/${encodeURIComponent(newSlug)}`,
          schema: [],
          body: '',
        };
      }
      return notFound(base, path, data);
    }
    const listed = books.find((b) => b.slug === slug) || {};
    const b = { ...listed, ...book };
    const url = `/book/${encodeURIComponent(slug)}`;
    const cover = absolute(site, b.coverUrl);
    const metaDesc = getBookDescription(b.title, b.seoDescription, b.shortDescription);
    const schemaDesc = b.seoDescription || b.shortDescription || b.fullDescription || metaDesc;
    const cats: Json[] = b.categories || [];
    const heading = formatBookHeading(b.title);
    const paragraphs = String(b.fullDescription || b.shortDescription || '')
      .split(/\n+/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter((p) => p.length > 0);
    const related = books
      .filter((item) => item.slug !== slug)
      .sort((x, y) => {
        const score = (cand: Json) =>
          (cand.categories || []).some((cc: Json) => cats.some((bc) => bc.id === cc.id)) ||
          (cand.seriesLinks || []).some((cs: Json) =>
            ((b.seriesLinks || []) as Json[]).some((bs) => bs.seriesId === cs.seriesId)
          )
            ? 1
            : 0;
        return score(y) - score(x);
      })
      .slice(0, 6);
    const facts: Array<[string, string]> = [
      ['المؤلف', '<a href="/about">الكاتب جهاد محمد حجاج</a>'],
      ...(b.publisher ? [['الناشر', esc(b.publisher)] as [string, string]] : []),
      ...(b.publicationYear ? [['سنة النشر', esc(b.publicationYear)] as [string, string]] : []),
      ...(b.pageCount ? [['عدد الصفحات', `${esc(b.pageCount)} صفحة`] as [string, string]] : []),
      ...(b.isbn ? [['ISBN', esc(b.isbn)] as [string, string]] : []),
      ...(cats.length
        ? [
            [
              'التصنيف',
              cats.map((c) => `<a href="/category/${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join('، '),
            ] as [string, string],
          ]
        : []),
      ['اللغة', 'العربية'],
      ['الصيغة', 'كتاب رقمي — قراءة أونلاين وتحميل PDF'],
    ];
    const availability =
      b.allowReading || b.allowDownload
        ? `النسخة الرقمية الرسمية من «${esc(b.title)}» متاحة على الموقع الرسمي للكاتب${b.allowReading ? ' للقراءة أونلاين' : ''}${b.allowReading && b.allowDownload ? ' و' : ''}${b.allowDownload ? 'للتحميل بصيغة PDF مجانًا' : ''}. النسخة من إصدار ${esc(b.publisher || 'الكاتب')}${b.publicationYear ? ` سنة ${esc(b.publicationYear)}` : ''}.`
        : `هذه صفحة التعريف الرسمية بكتاب «${esc(b.title)}» للكاتب جهاد محمد حجاج.`;
    const seriesParts = ((b.seriesLinks || []) as Json[])
      .filter((l) => l.seriesTitle && l.seriesSlug)
      .map((l) => ({
        '@type': 'BookSeries',
        name: l.seriesTitle,
        url: `${site}/series/${encodeURIComponent(l.seriesSlug)}`,
        ...(l.volumeNumber != null ? { position: l.volumeNumber } : {}),
      }));
    const bookSchema: Json = {
      '@type': 'Book',
      '@id': `${site}${url}#book`,
      name: b.title,
      ...(b.subtitle ? { alternativeHeadline: b.subtitle } : {}),
      author: { '@id': `${site}/#author` },
      url: `${site}${url}`,
      mainEntityOfPage: `${site}${url}`,
      inLanguage: 'ar',
      bookFormat: 'https://schema.org/EBook',
      description: clip(schemaDesc, 900),
      ...(b.isbn ? { isbn: b.isbn } : {}),
      ...(b.pageCount ? { numberOfPages: b.pageCount } : {}),
      ...(b.publisher ? { publisher: { '@type': 'Organization', name: b.publisher } } : {}),
      ...(b.publicationYear
        ? { datePublished: String(b.publicationYear), copyrightYear: b.publicationYear }
        : {}),
      ...(b.publicationYear ? { copyrightHolder: { '@id': `${site}/#author` } } : {}),
      ...(cover ? { image: cover, thumbnailUrl: cover } : {}),
      ...(b.keywords
        ? {
            keywords: String(b.keywords)
              .split(/[-،,\n]/)
              .map((k) => k.trim())
              .filter(Boolean)
              .slice(0, 12)
              .join('، '),
          }
        : {}),
      ...(cats.length ? { genre: cats.map((c) => c.name) } : {}),
      ...(b.allowReading || b.allowDownload ? { isAccessibleForFree: true } : {}),
      ...(seriesParts.length === 1
        ? { isPartOf: seriesParts[0] }
        : seriesParts.length > 1
          ? { isPartOf: seriesParts }
          : {}),
    };
    const citationLine = `${b.title}${b.subtitle ? `: ${b.subtitle}` : ''} — جهاد محمد حجاج${
      b.publisher ? `، ${b.publisher}` : ''
    }${b.publicationYear ? `، ${b.publicationYear}` : ''}${
      b.pageCount ? `، ${b.pageCount} صفحة` : ''
    }${b.isbn ? `، ISBN ${b.isbn}` : ''}. ${site}${url}`;
    return {
      status: 200,
      title: getBookTitle(b.title, b.seoTitle),
      description: metaDesc,
      path: url,
      ogType: 'book',
      ogBook: {
        author: `${site}/about`,
        ...(b.isbn ? { isbn: b.isbn } : {}),
        ...(b.publicationYear ? { releaseDate: String(b.publicationYear) } : {}),
        tags: [...cats.map((c) => c.name), 'كتب إسلامية', 'تحميل PDF'].slice(0, 6),
      },
      image: cover,
      citation: {
        title: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title,
        author: 'جهاد محمد حجاج',
        publisher: b.publisher ? String(b.publisher) : undefined,
        year: b.publicationYear ? String(b.publicationYear) : undefined,
        isbn: b.isbn ? String(b.isbn) : undefined,
        pages: b.pageCount ? String(b.pageCount) : undefined,
      },
      schema: [
        ...base,
        bookSchema,
        {
          '@type': 'WebPage',
          '@id': `${site}${url}#webpage`,
          url: `${site}${url}`,
          name: heading,
          description: metaDesc,
          isPartOf: { '@id': `${site}/#website` },
          about: { '@id': `${site}${url}#book` },
          mainEntity: { '@id': `${site}${url}#book` },
          inLanguage: 'ar',
          ...(b.updatedAt ? { dateModified: String(b.updatedAt) } : {}),
          primaryImageOfPage: cover ? { '@type': 'ImageObject', url: cover } : undefined,
        },
        crumbs([['الرئيسية', '/'], ['المؤلفات', '/books'], [b.title, url]]),
      ],
      body: `<article><h1>${esc(heading)}</h1>${
        b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''
      }<p>تأليف: <a href="/about">الكاتب جهاد محمد حجاج</a>${
        cats.length
          ? ` — ${cats
              .map((c) => `<a href="/category/${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`)
              .join('، ')}`
          : ''
      }</p>${cover ? `<img src="${esc(cover)}" alt="غلاف كتاب ${esc(b.title)} — الكاتب جهاد حجاج" width="300" height="400" />` : ''}${
        paragraphs.length ? `<h2>عن كتاب ${esc(b.title)}</h2>${paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}` : ''
      }<h2>بيانات الكتاب</h2><table><tbody>${facts
        .map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`)
        .join('')}</tbody></table><h2>الاستشهاد بالكتاب</h2><p>يمكن الاستشهاد بهذا الكتاب بالصيغة التالية عند التوثيق أو الكتابة عنه:</p><blockquote><p>${esc(
        citationLine
      )}</p></blockquote><p>الرابط الدائم لصفحة الكتاب: <a href="${site}${url}">${site}${url}</a></p><h2>القراءة والتحميل</h2><p>${availability}</p><p><a href="/books">تصفح كل مؤلفات الكاتب</a> · <a href="/bibliography">فهرس المؤلفات الموثّق</a></p><h2>عن المؤلف</h2><p>${esc(
        clip(author.shortBio || 'جهاد محمد حجاج كاتب صحفي ومفكر إسلامي مصري، عضو اتحاد كتاب مصر، صدر له أكثر من مائتي كتاب في السيرة النبوية والتاريخ الإسلامي والعلوم الشرعية.', 420)
      )} <a href="/about">اقرأ السيرة الكاملة للكاتب جهاد حجاج</a>.</p><h2>كتب أخرى للكاتب</h2>${
        related.length
          ? `<ul>${related.map(bookLink).join('')}</ul>`
          : `<p>تُنشر بقية مؤلفات الكاتب على الموقع تدريجيًا. يمكنك الآن <a href="/books">تصفح المكتبة الرقمية</a>، أو الاطلاع على <a href="/bibliography">فهرس المؤلفات الموثّق بالمصادر ودور النشر</a>، أو <a href="/faq">الأسئلة الشائعة عن الكاتب</a>.</p>`
      }</article>`,
      bootstrapData: data,
    };
  }

  if (path === '/series') {
    return {
      status: 200,
      title: SERIES_LIST_TITLE,
      description: SERIES_LIST_DESCRIPTION,
      path: '/series',
      noIndex: series.length === 0,
      schema: [
        ...base,
        ...(series.length
          ? [
              {
                '@type': 'CollectionPage',
                '@id': `${site}/series#webpage`,
                url: `${site}/series`,
                name: 'سلاسل المؤلفات',
                isPartOf: { '@id': `${site}/#website` },
                about: { '@id': `${site}/#author` },
                inLanguage: 'ar',
                mainEntity: {
                  '@type': 'ItemList',
                  itemListElement: series.map((s, i) => ({
                    '@type': 'ListItem',
                    position: i + 1,
                    url: `${site}/series/${encodeURIComponent(s.slug)}`,
                    name: s.title,
                  })),
                },
              },
            ]
          : []),
        crumbs([['الرئيسية', '/'], ['السلاسل', '/series']]),
      ],
      body: `<h1>سلاسل المؤلفات</h1>${
        series.length
          ? `<p>مجموعات وموسوعات الكاتب جهاد محمد حجاج مرتبة حسب السلسلة والجزء.</p><ul>${series
              .map((s) => `<li><a href="/series/${encodeURIComponent(s.slug)}">${esc(s.title)}</a></li>`)
              .join('')}</ul>`
          : `<p>لم تُنشر بعد سلاسل رقمية على الموقع. يمكنك تصفح <a href="/books">الكتب المتاحة</a> أو <a href="/bibliography">فهرس المؤلفات الموثّق</a>.</p>`
      }`,
      bootstrapData: data,
    };
  }

  const seriesMatch = path.match(/^\/series\/([^/]+)$/);
  if (seriesMatch) {
    let slug = seriesMatch[1];
    try {
      slug = decodeURIComponent(seriesMatch[1]);
    } catch {
      return notFound(base, path, data);
    }
    const s = series.find((x) => x.slug === slug);
    if (!s) return notFound(base, path, data);
    const inSeries = books.filter((b) => (b.seriesLinks || []).some((l: Json) => l.seriesSlug === slug || l.seriesId === s.id));
    const url = `/series/${encodeURIComponent(slug)}`;
    return {
      status: 200,
      title: getSeriesTitle(s.title),
      description: getSeriesDescription(s.title, s.description),
      path: url,
      noIndex: inSeries.length === 0,
      image: absolute(site, s.coverUrl),
      schema: [
        ...base,
        {
          '@type': 'BookSeries',
          name: s.title,
          url: `${site}${url}`,
          author: { '@id': `${site}/#author` },
          inLanguage: 'ar',
          ...(s.description ? { description: clip(s.description, 500) } : {}),
        },
        crumbs([['الرئيسية', '/'], ['السلاسل', '/series'], [s.title, url]]),
      ],
      body: `<h1>سلسلة ${esc(s.title)}</h1>${s.description ? `<p>${esc(s.description)}</p>` : ''}${
        inSeries.length
          ? `<h2>أجزاء السلسلة</h2><ul>${inSeries.map(bookLink).join('')}</ul>`
          : `<p>لم تُنشر بعد أجزاء رقمية من هذه السلسلة. تصفح <a href="/books">الكتب المتاحة</a> أو <a href="/bibliography">فهرس المؤلفات</a>.</p>`
      }`,
      bootstrapData: data,
    };
  }

  if (path === '/bibliography') {
    const sorted = [...BIBLIOGRAPHY_ENTRIES].sort((x, y) => {
      const xy = Number(x.year || 9999);
      const yy = Number(y.year || 9999);
      return xy - yy || x.title.localeCompare(y.title, 'ar');
    });
    const rows = sorted
      .map((entry) => {
        const titleCell = entry.slug
          ? `<a href="/book/${encodeURIComponent(entry.slug)}">${esc(entry.title)}</a>`
          : esc(entry.title);
        const sources = entry.sources
          .map((s) => `<a href="${esc(s.url)}" rel="nofollow noopener">${esc(s.label)}</a>`)
          .join('، ');
        return `<tr><td>${titleCell}${entry.subtitle ? `<br /><small>${esc(entry.subtitle)}</small>` : ''}${
          entry.note ? `<br /><small>${esc(entry.note)}</small>` : ''
        }</td><td>${esc(entry.publisher || '—')}</td><td>${esc(entry.year || '—')}</td><td>${esc(
          entry.pages || '—'
        )}</td><td>${sources || '—'}</td><td>${
          entry.slug ? '<a href="/books">متاح للقراءة والتحميل</a>' : 'غير منشور رقميًا بعد'
        }</td></tr>`;
      })
      .join('');
    const bibliographySchema: Json = {
      '@type': 'ItemList',
      '@id': `${site}/bibliography#list`,
      name: 'فهرس مؤلفات الكاتب جهاد حجاج',
      numberOfItems: sorted.length,
      itemListElement: sorted.map((entry, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Book',
          name: entry.title,
          author: { '@id': `${site}/#author` },
          inLanguage: 'ar',
          ...(entry.publisher ? { publisher: { '@type': 'Organization', name: entry.publisher } } : {}),
          ...(entry.year ? { datePublished: entry.year } : {}),
          ...(entry.pages ? { numberOfPages: Number(entry.pages) } : {}),
          ...(entry.slug ? { url: `${site}/book/${encodeURIComponent(entry.slug)}` } : {}),
        },
      })),
    };
    return {
      status: 200,
      title: BIBLIOGRAPHY_TITLE,
      description: BIBLIOGRAPHY_DESCRIPTION,
      path: '/bibliography',
      image: portrait,
      schema: [
        ...base,
        {
          '@type': 'WebPage',
          '@id': `${site}/bibliography#webpage`,
          url: `${site}/bibliography`,
          name: BIBLIOGRAPHY_TITLE,
          description: BIBLIOGRAPHY_DESCRIPTION,
          isPartOf: { '@id': `${site}/#website` },
          about: { '@id': `${site}/#author` },
          mainEntity: { '@id': `${site}/bibliography#list` },
          inLanguage: 'ar',
        },
        bibliographySchema,
        crumbs([['الرئيسية', '/'], ['فهرس المؤلفات', '/bibliography']]),
      ],
      body: `<article><h1>فهرس مؤلفات الكاتب جهاد حجاج</h1><p>${esc(
        BIBLIOGRAPHY_INTRO
      )}</p><h2>قائمة المؤلفات الموثّقة (${sorted.length} عنوانًا)</h2><table><thead><tr><th scope="col">العنوان</th><th scope="col">الناشر</th><th scope="col">السنة</th><th scope="col">الصفحات</th><th scope="col">المصدر</th><th scope="col">الإتاحة</th></tr></thead><tbody>${rows}</tbody></table><h2>المنهجية والمصادر</h2><p>${esc(
        BIBLIOGRAPHY_METHOD
      )}</p><h2>الكتب المتاحة على الموقع</h2><p>الكتب التي اكتملت رقمنتها متاحة في <a href="/books">المكتبة الرقمية</a> للقراءة أونلاين والتحميل PDF مجانًا. للتعرف على الكاتب وسيرته، اقرأ <a href="/about">سيرة الكاتب جهاد محمد حجاج</a>، وللأسئلة المتكررة راجع <a href="/faq">الأسئلة الشائعة</a>.</p></article>`,
      bootstrapData: data,
    };
  }


  if (path === '/about') {
    const milestones = parseJson<Array<Json>>(author.milestonesJson, []);
    const achievements = parseJson<string[]>(author.achievementsJson, []);
    return {
      status: 200,
      title: ABOUT_TITLE,
      description: ABOUT_DESCRIPTION,
      path: '/about',
      ogType: 'profile',
      image: portrait,
      schema: [
        { ...person, description: clip(author.fullBio || author.shortBio || '', 1000) || undefined },
        website,
        {
          '@type': 'ProfilePage',
          '@id': `${site}/about#webpage`,
          url: `${site}/about`,
          name: ABOUT_TITLE,
          mainEntity: { '@id': `${site}/#author` },
          isPartOf: { '@id': `${site}/#website` },
          inLanguage: 'ar',
        },
        crumbs([['الرئيسية', '/'], ['عن الكاتب', '/about']]),
      ],
      body: `<h1>سيرة الكاتب جهاد محمد حجاج</h1>${String(author.fullBio || author.shortBio || '')
        .split(/\n+/)
        .filter(Boolean)
        .map((p) => `<p>${esc(p)}</p>`)
        .join('')}${author.literaryBackground ? `<h2>المسيرة الأدبية</h2><p>${esc(author.literaryBackground)}</p>` : ''}${
        author.journalisticBackground ? `<h2>المسيرة الصحفية</h2><p>${esc(author.journalisticBackground)}</p>` : ''
      }${
        milestones.length
          ? `<h2>محطات</h2><ul>${milestones.map((m) => `<li>${esc(m.year)}: ${esc(m.title)}${m.description ? ` — ${esc(m.description)}` : ''}</li>`).join('')}</ul>`
          : ''
      }${achievements.length ? `<h2>العضويات والإنجازات</h2><ul>${achievements.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}<p><a href="/faq">أسئلة شائعة عن الكاتب جهاد حجاج</a></p>`,
      bootstrapData: data,
    };
  }

  if (path === '/faq') {
    const faqItems = buildFaqItems(categories.map((c) => c.name));
    const faqSchema: Json = {
      '@type': 'FAQPage',
      '@id': `${site}/faq#faq`,
      url: `${site}/faq`,
      name: FAQ_TITLE,
      inLanguage: 'ar',
      isPartOf: { '@id': `${site}/#website` },
      about: { '@id': `${site}/#author` },
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.schemaAnswer,
        },
      })),
    };
    const faqBody = faqItems
      .map(
        (item) =>
          `<section><h2>${esc(item.number)}. ${esc(item.question)}</h2><p>${esc(item.answer)}</p>${
            item.bullets?.length
              ? `<ul>${item.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
              : ''
          }</section>`
      )
      .join('');
    return {
      status: 200,
      title: FAQ_TITLE,
      description: FAQ_DESCRIPTION,
      path: '/faq',
      image: portrait,
      schema: [...base, faqSchema, crumbs([['الرئيسية', '/'], ['الأسئلة الشائعة', '/faq']])],
      body: `<h1>الأسئلة الشائعة عن الكاتب جهاد حجاج</h1>${faqBody}`,
      bootstrapData: data,
    };
  }

  if (path === '/contact') {
    const contactEmail = typeof settings.contactEmail === 'string' ? settings.contactEmail.trim() : '';
    const contactPhone = typeof settings.contactPhone === 'string' ? settings.contactPhone.trim() : '';
    const contactLocation = typeof settings.contactLocation === 'string' ? settings.contactLocation.trim() : '';
    const whatsapp = typeof social.whatsapp === 'string' ? social.whatsapp.trim() : '';
    const contactItems = [
      contactEmail ? `<li>البريد الإلكتروني: <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a></li>` : '',
      contactPhone ? `<li>الهاتف: <a href="tel:${esc(contactPhone)}">${esc(contactPhone)}</a></li>` : '',
      whatsapp ? `<li>واتساب: <a href="${esc(whatsapp)}">تواصل مباشر عبر واتساب</a></li>` : '',
      contactLocation ? `<li>الموقع: ${esc(contactLocation)}</li>` : '',
    ].filter(Boolean);

    return {
      status: 200,
      title: CONTACT_TITLE,
      description: CONTACT_DESCRIPTION,
      path: '/contact',
      schema: [...base, { '@type': 'ContactPage', url: `${site}/contact`, inLanguage: 'ar' }],
      body: `<h1>تواصل مع الكاتب جهاد حجاج</h1><p>نرحب بتواصلكم واستفساراتكم حول مؤلفات وإصدارات الكاتب جهاد حجاج وطلبات النشر والتوزيع.</p><p>يمكن أن يكون التواصل بخصوص: حقوق النشر وإعادة الطبع، أو الاقتباس من الكتب أو من صفحات الموقع، أو طلب نسخة مطبوعة من إصدار غير متاح رقميًا، أو دعوة لحضور ندوة أو مناقشة، أو الإبلاغ عن رابط تحميل لا يعمل.</p>${
        contactItems.length ? `<ul>${contactItems.join('')}</ul>` : ''
      }<p>قبل التواصل بخصوص حقوق النشر أو إعادة الطبع، يمكنك الرجوع إلى <a href="/bibliography">فهرس المؤلفات الموثّق</a> لمعرفة دار النشر وسنة الإصدار لكل عنوان، ومراجعة <a href="/about">سيرة الكاتب</a> و<a href="/faq">الأسئلة الشائعة</a>.</p>`,
      bootstrapData: data,
    };
  }

  if (path === '/archive') {
    return {
      status: 200,
      title: ARCHIVE_TITLE,
      description: ARCHIVE_DESCRIPTION,
      path: '/archive',
      noIndex: settings.archivePublicEnabled !== true,
      schema: base,
      body: '<h1>الأرشيف الصحفي</h1>',
      bootstrapData: data,
    };
  }

  return notFound(base, path, data);
}

function notFound(schema: Json[], path: string, bootstrapData?: Json | null): Page {
  return {
    status: 404,
    title: NOT_FOUND_TITLE,
    description: HOME_DESCRIPTION,
    path,
    noIndex: true,
    schema,
    body: '<h1>الصفحة غير موجودة</h1><p><a href="/books">تصفح مؤلفات الكاتب جهاد حجاج</a></p>',
    bootstrapData: bootstrapData ?? null,
  };
}

function render(html: string, page: Page, site: string): string {
  const url = `${site}${page.path}`;
  const image = page.image || `${site}/og-default.png`;
  const head = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    `<meta name="author" content="جهاد محمد حجاج" />`,
    `<meta name="robots" content="${page.noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'}" />`,
    page.noIndex ? '' : `<link rel="canonical" href="${esc(url)}" />`,
    ...AUTHOR_SAME_AS.map((sameAsUrl) => `<link rel="me" href="${esc(sameAsUrl)}" />`),
    `<meta property="og:site_name" content="${esc(BRAND)}" />`,
    `<meta property="og:locale" content="ar_EG" />`,
    `<meta property="og:type" content="${esc(page.ogType || 'website')}" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:alt" content="${esc(page.title)}" />`,
    ...(page.ogBook
      ? [
          page.ogBook.author ? `<meta property="book:author" content="${esc(page.ogBook.author)}" />` : '',
          page.ogBook.isbn ? `<meta property="book:isbn" content="${esc(page.ogBook.isbn)}" />` : '',
          page.ogBook.releaseDate
            ? `<meta property="book:release_date" content="${esc(page.ogBook.releaseDate)}" />`
            : '',
          ...(page.ogBook.tags || []).map(
            (tag) => `<meta property="book:tag" content="${esc(tag)}" />`
          ),
        ]
      : []),
    ...(page.citation
      ? [
          `<meta name="citation_title" content="${esc(page.citation.title)}" />`,
          `<meta name="citation_author" content="${esc(page.citation.author)}" />`,
          page.citation.publisher
            ? `<meta name="citation_publisher" content="${esc(page.citation.publisher)}" />`
            : '',
          page.citation.year
            ? `<meta name="citation_publication_date" content="${esc(page.citation.year)}" />`
            : '',
          page.citation.isbn ? `<meta name="citation_isbn" content="${esc(page.citation.isbn)}" />` : '',
          `<meta name="citation_language" content="ar" />`,
          `<meta name="citation_public_url" content="${esc(url)}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    page.schema.length
      ? `<script id="schema-org-ld" type="application/ld+json">${safeJson({ '@context': 'https://schema.org', '@graph': page.schema })}</script>`
      : '',
    page.bootstrapData
      ? `<script id="__BOOTSTRAP__" type="application/json">${safeJson(page.bootstrapData)}</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+(?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+)"[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<script id="schema-org-ld"[\s\S]*?<\/script>\s*/i, '')
    .replace(/<script id="__BOOTSTRAP__"[\s\S]*?<\/script>\s*/i, '');

  const body = page.body
    ? `<div style="max-width:760px;margin:0 auto;padding:32px 20px;font-family:'IBM Plex Sans Arabic',sans-serif;line-height:1.9">${page.body}${nav}</div>`
    : '';

  return stripped
    .replace('<meta name="viewport" content="width=device-width, initial-scale=1.0" />', (m) => `${m}\n    ${head}`)
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`);
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const requestOrigin = `${request.headers.get('x-forwarded-proto') || 'https'}://${request.headers.get('x-forwarded-host') || request.headers.get('host') || reqUrl.host}`;
  const site = CONFIGURED_SITE || requestOrigin;
  let rawPath = reqUrl.searchParams.get('path') || '/';
  if (!rawPath.startsWith('/')) rawPath = `/${rawPath}`;

  if (rawPath.length > 1 && rawPath.endsWith('/')) {
    const cleanPath = rawPath.replace(/\/+$/, '') || '/';
    const extraParams = new URLSearchParams(reqUrl.searchParams);
    extraParams.delete('path');
    const qs = extraParams.toString();
    return new Response(null, {
      status: 301,
      headers: {
        Location: `${site}${cleanPath}${qs ? `?${qs}` : ''}`,
        'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
      },
    });
  }

  const path = rawPath;

  let html: string;
  try {
    html = await getTemplate(requestOrigin);
  } catch {
    return new Response('Service unavailable', { status: 503, headers: { 'Retry-After': '30' } });
  }

  try {
    const page = await buildPage(path, site);
    if (page.redirectTo) {
      return new Response(null, {
        status: page.status,
        headers: {
          Location: page.redirectTo,
          'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
        },
      });
    }
    return new Response(render(html, page, site), {
      status: page.status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control':
          page.status === 200
            ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400'
            : 'public, max-age=0, s-maxage=60',
        ...(page.noIndex ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
      },
    });
  } catch (error) {
    // Backend unreachable: tell bots 503 so they retry later; serve noindex app shell to visitors.
    console.error('render failed', path, error);
    const ua = request.headers.get('user-agent') || '';
    if (/googlebot|bingbot|bot|crawler|spider/i.test(ua)) {
      return new Response('Service temporarily unavailable', {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Retry-After': '60',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex',
        },
      });
    }
    const fallbackHtml = html.replace(
      '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      (m) => `${m}\n    <meta name="robots" content="noindex" />`
    );
    return new Response(fallbackHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=30',
        'X-Robots-Tag': 'noindex',
      },
    });
  }
}

export async function HEAD(request: Request): Promise<Response> {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
