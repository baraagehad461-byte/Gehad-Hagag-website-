type Json = Record<string, any>;

const API = (process.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');
const CONFIGURED_SITE = (process.env.SITE_URL || '').replace(/\/+$/, '');

let bootstrapCache: { data: Json; at: number } | null = null;

async function getBootstrap(): Promise<Json> {
  if (bootstrapCache && Date.now() - bootstrapCache.at < 60_000) return bootstrapCache.data;
  const res = await fetch(`${API}/api/public/bootstrap`);
  if (!res.ok) throw new Error(`bootstrap ${res.status}`);
  bootstrapCache = { data: await res.json(), at: Date.now() };
  return bootstrapCache.data;
}

const escXml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

function toDateMs(value: unknown): number | null {
  if (!value) return null;
  const ms = Date.parse(String(value));
  return Number.isNaN(ms) ? null : ms;
}

function latestLastmod(...values: unknown[]): string | null {
  let best: number | null = null;
  for (const val of values) {
    const ms = toDateMs(val);
    if (ms !== null && (best === null || ms > best)) {
      best = ms;
    }
  }
  return best !== null ? new Date(best).toISOString().slice(0, 10) : null;
}

interface SitemapEntry {
  loc: string;
  lastmod: string | null;
  images?: Array<{ loc: string; title?: string }>;
}

function buildSitemapXml(data: Json, site: string): string {
  const settings: Json = data.settings || {};
  const author: Json = data.authorProfile || {};
  const books: Json[] = data.books || [];
  const categories: Json[] = (data.categories || []).filter(
    (c: Json) => c.isVisible !== false && !c.isArchived
  );
  const series: Json[] = (data.series || []).filter((s: Json) => s.isVisible !== false);

  const bookDates = books.map((b) => b.updatedAt || b.createdAt);
  const settingsDate = settings.updatedAt || null;
  const authorDate = author.updatedAt || settingsDate;

  const entries: SitemapEntry[] = [
    { loc: `${site}/`, lastmod: latestLastmod(settingsDate, authorDate, ...bookDates) },
    { loc: `${site}/books`, lastmod: latestLastmod(settingsDate, ...bookDates) },
    { loc: `${site}/bibliography`, lastmod: latestLastmod(settingsDate, authorDate) },
    { loc: `${site}/about`, lastmod: latestLastmod(authorDate, settingsDate) },
    { loc: `${site}/faq`, lastmod: latestLastmod(authorDate, settingsDate) },
    { loc: `${site}/contact`, lastmod: latestLastmod(settingsDate) },
  ];

  // /series is noindexed while it has no series, so it stays out of the sitemap
  // (a sitemap entry for a noindex page is a contradictory signal).
  const seriesWithBooks = series
    .map((s) => ({
      series: s,
      booksInSeries: books.filter((b) =>
        (b.seriesLinks || []).some((l: Json) => l.seriesSlug === s.slug || l.seriesId === s.id)
      ),
    }))
    .filter((entry) => entry.booksInSeries.length > 0);

  if (seriesWithBooks.length > 0) {
    entries.push({
      loc: `${site}/series`,
      lastmod: latestLastmod(
        settingsDate,
        ...seriesWithBooks.flatMap((entry) =>
          entry.booksInSeries.map((b) => b.updatedAt || b.createdAt)
        )
      ),
    });
  }

  if (settings.archivePublicEnabled === true) {
    const articles: Json[] = data.articles || [];
    entries.push({
      loc: `${site}/archive`,
      lastmod: latestLastmod(settingsDate, ...articles.map((a) => a.updatedAt || a.createdAt)),
    });
  }

  for (const b of books) {
    const cover = typeof b.coverUrl === 'string' ? b.coverUrl.trim() : '';
    const coverLoc = cover
      ? /^https?:\/\//.test(cover)
        ? cover
        : `${site}${cover.startsWith('/') ? '' : '/'}${cover}`
      : '';
    entries.push({
      loc: `${site}/book/${encodeURIComponent(b.slug)}`,
      lastmod: latestLastmod(b.updatedAt, b.createdAt),
      ...(coverLoc
        ? { images: [{ loc: coverLoc, title: `غلاف كتاب ${String(b.title ?? '')}`.trim() }] }
        : {}),
    });
  }

  // Only include categories that have at least one published book.
  for (const c of categories) {
    const inCat = books.filter(
      (b) =>
        (b.categories || []).some((bc: Json) => bc.slug === c.slug) ||
        (b.categoryIds || []).includes(c.id)
    );
    const count = Math.max(inCat.length, Number(c.bookCount || 0));
    if (count > 0) {
      entries.push({
        loc: `${site}/category/${encodeURIComponent(c.slug)}`,
        lastmod: latestLastmod(c.updatedAt, ...inCat.map((b) => b.updatedAt || b.createdAt)),
      });
    }
  }

  for (const { series: s, booksInSeries } of seriesWithBooks) {
    entries.push({
      loc: `${site}/series/${encodeURIComponent(s.slug)}`,
      lastmod: latestLastmod(s.updatedAt, ...booksInSeries.map((b) => b.updatedAt || b.createdAt)),
    });
  }

  const body = entries
    .map((entry) => {
      const lines = [`    <loc>${escXml(entry.loc)}</loc>`];
      for (const image of entry.images || []) {
        lines.push(
          `    <image:image>\n      <image:loc>${escXml(image.loc)}</image:loc>${
            image.title ? `\n      <image:title>${escXml(image.title)}</image:title>` : ''
          }\n    </image:image>`
        );
      }
      if (entry.lastmod) {
        lines.push(`    <lastmod>${entry.lastmod}</lastmod>`);
      }
      return `  <url>\n${lines.join('\n')}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`;
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const requestOrigin = `${request.headers.get('x-forwarded-proto') || 'https'}://${
    request.headers.get('x-forwarded-host') || request.headers.get('host') || reqUrl.host
  }`;
  const site = CONFIGURED_SITE || requestOrigin;

  try {
    const data = await getBootstrap();
    const xml = buildSitemapXml(data, site);
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('sitemap failed', error);
    return new Response('Service temporarily unavailable', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Retry-After': '60',
        'Cache-Control': 'no-store',
      },
    });
  }
}

export async function HEAD(request: Request): Promise<Response> {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
