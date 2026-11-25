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
  ABOUT_DESCRIPTION,
  ABOUT_TITLE,
  ADMIN_TITLE,
  ARCHIVE_DESCRIPTION,
  ARCHIVE_TITLE,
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
    return new URL(url, url.startsWith('/api/') || url.startsWith('/uploads/') ? API : site).href;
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
  image?: string | null;
  schema: Json[];
  body: string;
  bootstrapData?: Json | null;
}

const bookLink = (b: Json) =>
  `<li><a href="/book/${encodeURIComponent(b.slug)}">${esc(b.title)}</a>${
    b.shortDescription ? ` — ${esc(clip(b.shortDescription, 160))}` : ''
  }</li>`;

const nav = `<nav aria-label="روابط الموقع"><ul>
<li><a href="/">الرئيسية</a></li>
<li><a href="/books">المكتبة الرقمية</a></li>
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
  const sameAs = Object.entries(social)
    .filter(([key, val]) => {
      if (key === 'whatsapp' || key === 'phone' || key === 'tel') return false;
      if (typeof val !== 'string') return false;
      const v = val.trim();
      if (!/^https?:\/\//.test(v)) return false;
      if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\b/i.test(v)) return false;
      return true;
    })
    .map(([, val]) => val.trim());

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
      }${featured.length ? `<h2>من مؤلفات الكاتب</h2><ul>${featured.map(bookLink).join('')}</ul>` : ''}${
        categories.length
          ? `<h2>أقسام المكتبة</h2><ul>${categories
              .map((c) => `<li><a href="/category/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`)
              .join('')}</ul>`
          : ''
      }`,
      bootstrapData: data,
    };
  }

  if (path === '/books') {
    return {
      status: 200,
      title: BOOKS_TITLE,
      description: BOOKS_DESCRIPTION,
      path: '/books',
      schema: [
        ...base,
        ...(books.length
          ? [
              {
                '@type': 'CollectionPage',
                '@id': `${site}/books#webpage`,
                url: `${site}/books`,
                name: 'مؤلفات الكاتب جهاد حجاج',
                isPartOf: { '@id': `${site}/#website` },
                inLanguage: 'ar',
                mainEntity: {
                  '@type': 'ItemList',
                  itemListElement: books.map((b, i) => ({
                    '@type': 'ListItem',
                    position: i + 1,
                    url: `${site}/book/${encodeURIComponent(b.slug)}`,
                    name: b.title,
                  })),
                },
              },
            ]
          : []),
        crumbs([['الرئيسية', '/'], ['المؤلفات', '/books']]),
      ],
      body: `<h1>مؤلفات الكاتب جهاد حجاج</h1>${
        categories.length
          ? `<h2>أقسام المكتبة</h2><ul>${categories
              .map((c) => `<li><a href="/category/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`)
              .join('')}</ul>`
          : ''
      }${
        books.length ? `<ul>${books.map(bookLink).join('')}</ul>` : '<p>سيتم نشر مؤلفات الكاتب جهاد حجاج هنا قريبًا.</p>'
      }`,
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
    return {
      status: 200,
      title: getCategoryTitle(cat.name),
      description: getCategoryDescription(cat.name, cat.description),
      path: catPath,
      schema: [
        ...base,
        ...(inCat.length
          ? [
              {
                '@type': 'CollectionPage',
                '@id': `${site}${catPath}#webpage`,
                url: `${site}${catPath}`,
                name: cat.name,
                isPartOf: { '@id': `${site}/#website` },
                inLanguage: 'ar',
                mainEntity: {
                  '@type': 'ItemList',
                  itemListElement: inCat.map((b, i) => ({
                    '@type': 'ListItem',
                    position: i + 1,
                    url: `${site}/book/${encodeURIComponent(b.slug)}`,
                    name: b.title,
                  })),
                },
              },
            ]
          : []),
        crumbs([['الرئيسية', '/'], ['المؤلفات', '/books'], [cat.name, catPath]]),
      ],
      body: `<h1>${esc(cat.name)}</h1>${cat.description ? `<p>${esc(cat.description)}</p>` : ''}${
        inCat.length ? `<ul>${inCat.map(bookLink).join('')}</ul>` : ''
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
      inLanguage: 'ar',
      bookFormat: 'https://schema.org/EBook',
      description: clip(schemaDesc, 500),
      ...(b.isbn ? { isbn: b.isbn } : {}),
      ...(b.pageCount ? { numberOfPages: b.pageCount } : {}),
      ...(b.publisher ? { publisher: { '@type': 'Organization', name: b.publisher } } : {}),
      ...(b.publicationYear ? { datePublished: String(b.publicationYear) } : {}),
      ...(cover ? { image: cover } : {}),
      ...(b.keywords ? { keywords: b.keywords } : {}),
      ...(cats.length ? { genre: cats.map((c) => c.name) } : {}),
      ...(seriesParts.length === 1
        ? { isPartOf: seriesParts[0] }
        : seriesParts.length > 1
          ? { isPartOf: seriesParts }
          : {}),
      ...(b.allowReading || b.allowDownload ? { isAccessibleForFree: true } : {}),
    };
    return {
      status: 200,
      title: getBookTitle(b.title, b.seoTitle),
      description: metaDesc,
      path: url,
      ogType: 'book',
      image: cover,
      schema: [...base, bookSchema, crumbs([['الرئيسية', '/'], ['المؤلفات', '/books'], [b.title, url]])],
      body: `<h1>${esc(formatBookHeading(b.title))}</h1>${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''}<p>تأليف: <a href="/about">الكاتب جهاد محمد حجاج</a></p>${
        cover ? `<img src="${esc(cover)}" alt="غلاف كتاب ${esc(b.title)}" width="300" />` : ''
      }<p>${esc(b.fullDescription || b.shortDescription || '')}</p><ul>${[
        b.publisher && `<li>الناشر: ${esc(b.publisher)}</li>`,
        b.publicationYear && `<li>سنة النشر: ${esc(b.publicationYear)}</li>`,
        b.pageCount && `<li>عدد الصفحات: ${esc(b.pageCount)}</li>`,
        b.isbn && `<li>ISBN: ${esc(b.isbn)}</li>`,
        ...cats.map((c) => `<li>القسم: <a href="/category/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`),
      ]
        .filter(Boolean)
        .join('')}</ul>`,
      bootstrapData: data,
    };
  }

  if (path === '/series') {
    return {
      status: 200,
      title: SERIES_LIST_TITLE,
      description: SERIES_LIST_DESCRIPTION,
      path: '/series',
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
          ? `<ul>${series.map((s) => `<li><a href="/series/${encodeURIComponent(s.slug)}">${esc(s.title)}</a></li>`).join('')}</ul>`
          : '<p>ستظهر سلاسل مؤلفات الكاتب هنا فور نشرها.</p>'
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
        inSeries.length ? `<ul>${inSeries.map(bookLink).join('')}</ul>` : ''
      }`,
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
      body: `<h1>تواصل مع الكاتب جهاد حجاج</h1><p>نرحب بتواصلكم واستفساراتكم حول مؤلفات وإصدارات الكاتب جهاد حجاج وطلبات النشر والتوزيع.</p>${
        contactItems.length ? `<ul>${contactItems.join('')}</ul>` : ''
      }`,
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
    `<meta name="robots" content="${page.noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'}" />`,
    page.noIndex ? '' : `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:site_name" content="${esc(BRAND)}" />`,
    `<meta property="og:locale" content="ar_EG" />`,
    `<meta property="og:type" content="${esc(page.ogType || 'website')}" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:alt" content="${esc(page.title)}" />`,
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
