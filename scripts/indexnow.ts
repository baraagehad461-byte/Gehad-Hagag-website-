import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function resolveKey(): Promise<string> {
  const fromEnv = (process.env.INDEXNOW_KEY || '').trim();
  if (fromEnv) return fromEnv;

  const publicDir = join(process.cwd(), 'public');
  const entries = await readdir(publicDir);
  const keyFile = entries.find((name) => /^[0-9a-f]{32}\.txt$/i.test(name));
  if (!keyFile) {
    throw new Error('No 32-hex IndexNow key file found in public/ and INDEXNOW_KEY is not set.');
  }
  const content = (await readFile(join(publicDir, keyFile), 'utf8')).trim();
  const expected = keyFile.replace(/\.txt$/i, '');
  if (content !== expected) {
    throw new Error(`Key file public/${keyFile} content does not match its filename.`);
  }
  return content;
}

async function fetchSitemapUrls(sitemapUrl: string): Promise<string[]> {
  const res = await fetch(sitemapUrl);
  if (!res.ok) {
    throw new Error(`Failed to fetch sitemap ${sitemapUrl}: HTTP ${res.status}`);
  }
  const xml = await res.text();
  const urls: string[] = [];
  for (const match of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
    const loc = decodeXmlEntities(match[1].trim());
    if (loc) urls.push(loc);
  }
  return Array.from(new Set(urls));
}

async function main() {
  const siteUrl = (process.env.SITE_URL || 'https://gehadhagag.com').replace(/\/+$/, '');
  const host = new URL(siteUrl).host;
  const key = await resolveKey();
  const keyLocation = `${siteUrl}/${key}.txt`;
  const sitemapUrl = `${siteUrl}/sitemap.xml`;

  const urlList = await fetchSitemapUrls(sitemapUrl);
  if (urlList.length === 0) {
    console.log('Sitemap returned 0 URLs; nothing to submit.');
    return;
  }

  const payload = {
    host,
    key,
    keyLocation,
    urlList,
  };

  if (process.argv.includes('--dry-run')) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  console.log(`IndexNow submitted ${urlList.length} URLs -> HTTP ${res.status}${text ? `: ${text}` : ''}`);
  if (!res.ok) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
