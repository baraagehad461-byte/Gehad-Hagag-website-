const apiOrigin = (process.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');

export const config = {
  framework: 'vite',
  installCommand: 'npx --yes --package=bun@1.4.4 -- bun install --frozen-lockfile',
  buildCommand: 'npx --yes --package=bun@1.4.4 -- bun run build',
  outputDirectory: 'dist',
  rewrites: [
    ...(apiOrigin ? [
      { source: '/robots.txt', destination: `${apiOrigin}/robots.txt` },
      { source: '/sitemap.xml', destination: `${apiOrigin}/sitemap.xml` },
    ] : []),
    { source: '/((?!assets/|robots\\.txt$|sitemap\\.xml$).*)', destination: '/index.html' },
  ],
  headers: [
    { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    {
      source: '/(.*)',
      headers: [
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    },
  ],
};
