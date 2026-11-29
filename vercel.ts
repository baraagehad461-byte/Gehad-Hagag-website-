// The one public address. Every other host (www, *.vercel.app aliases) redirects here
// so Google indexes a single copy of each page.
const siteUrl = (process.env.SITE_URL || '').replace(/\/+$/, '');
const siteHost = siteUrl ? new URL(siteUrl).host : '';
const apiOrigin = (process.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');
const aliasHosts = siteHost
  ? [`www.${siteHost}`, 'gehad-hagag.vercel.app', 'gehad-hagag-sohailcollege2032008-9032s-projects.vercel.app']
  : [];

export const config = {
  framework: 'vite',
  installCommand: 'npx --yes --package=bun@1.4.4 -- bun install --frozen-lockfile',
  // index.html becomes app-shell.html so "/" is not served statically: every page goes
  // through api/render.ts, which injects per-page meta tags and crawlable content.
  buildCommand: 'node scripts/check-api-imports.mjs && npx --yes --package=bun@1.4.4 -- bun run build && mv dist/index.html dist/app-shell.html',
  outputDirectory: 'dist',
  functions: {
    'api/render.ts': { includeFiles: 'dist/app-shell.html', maxDuration: 10 },
    'api/sitemap.ts': { maxDuration: 10 },
    'api/llms.ts': { maxDuration: 10 },
  },
  redirects: aliasHosts.flatMap((host) => [
    {
      source: '/',
      has: [{ type: 'host', value: host }],
      destination: `${siteUrl}/`,
      permanent: true,
    },
    {
      source: '/:path*',
      has: [{ type: 'host', value: host }],
      destination: `${siteUrl}/:path*`,
      permanent: true,
    },
  ]),
  rewrites: [
    { source: '/sitemap.xml', destination: '/api/sitemap' },
    { source: '/llms.txt', destination: '/api/llms' },
    // Covers are uploaded to the API service. Serving them from the site's own
    // host keeps image URLs on gehadhagag.com (Image search, social cards).
    ...(apiOrigin
      ? [{ source: '/uploads/:path*', destination: `${apiOrigin}/uploads/:path*` }]
      : []),
    { source: '/((?!assets/|api/|robots\\.txt$|sitemap\\.xml$|llms\\.txt$|[0-9a-f]{32}\\.txt$).*)', destination: '/api/render?path=/$1' },
  ],
  headers: [
    { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    { source: '/app-shell.html', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    {
      source: '/(.*)',
      headers: [
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    },
  ],
};
