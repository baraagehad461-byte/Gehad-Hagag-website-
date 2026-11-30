#!/usr/bin/env node
/**
 * Extra stage/production acceptance: update_book field preservation,
 * import_books, and update_site_settings merge safety.
 *
 * Usage:
 *   MCP_URL="https://.../mcp/<token>" node scripts/acceptance-extra.mjs
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const MCP_URL = process.env.MCP_URL;
if (!MCP_URL) {
  console.error('MCP_URL is required');
  process.exit(2);
}

const stamp = Date.now().toString(36);
const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} - ${name}${detail ? ` :: ${detail}` : ''}`);
}
function payloadOf(result) {
  const text = (result.content || []).find((item) => item.type === 'text')?.text || '';
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function call(client, name, args) {
  const result = await client.callTool({ name, arguments: args || {} });
  if (result.isError) throw new Error(`${name} failed: ${payloadOf(result).raw || 'unknown'}`);
  return payloadOf(result);
}

async function main() {
  const client = new Client({ name: 'gehad-mcp-acceptance-extra', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL)));

  // --- update_book must preserve untouched fields -------------------------
  const longDescription = 'وصف كامل للاختبار. '.repeat(40).slice(0, 500);
  const created = await call(client, 'create_book', {
    title: `كتاب تحديث MCP ${stamp}`,
    shortDescription: 'الوصف الأصلي',
    fullDescription: longDescription,
    publisher: 'ناشر أصلي',
    publicationYear: 2025,
    status: 'draft',
  });
  const bookId = created.bookId;

  await call(client, 'update_book', { bookId, shortDescription: 'الوصف بعد التحديث', seoTitle: 'عنوان SEO جديد' });
  const updated = await call(client, 'get_book', { bookId });
  record('update_book changes requested field', updated.shortDescription === 'الوصف بعد التحديث', updated.shortDescription);
  record('update_book preserves fullDescription', updated.fullDescription === longDescription, `${(updated.fullDescription || '').length} chars`);
  record('update_book preserves publisher/year', updated.publisher === 'ناشر أصلي' && updated.publicationYear === 2025, `${updated.publisher}/${updated.publicationYear}`);
  record('update_book sets seoTitle', updated.seoTitle === 'عنوان SEO جديد', updated.seoTitle);

  // --- import_books -------------------------------------------------------
  const imported = await call(client, 'import_books', {
    rows: [
      { title: `كتاب مستورد 1 ${stamp}`, shortDescription: 'استيراد اختبار' },
      { title: `كتاب مستورد 2 ${stamp}`, publisher: 'ناشر استيراد' },
    ],
    publishImmediately: false,
  });
  record('import_books imported rows', imported.importedCount === 2, `importedCount=${imported.importedCount}`);

  const list = await call(client, 'list_books', { search: `كتاب مستورد`, limit: 50 });
  const importedBooks = (list.books || []).filter((book) => book.title.includes(stamp));
  record('imported books listed as drafts', importedBooks.length === 2 && importedBooks.every((book) => book.status === 'draft'), `${importedBooks.length} rows`);

  // --- update_site_settings merge safety ---------------------------------
  const before = await call(client, 'site_overview');
  const originalSiteName = before.siteName;
  const originalContact = JSON.stringify(before.contact);
  const temporaryName = `${originalSiteName} — اختبار`;
  try {
    await call(client, 'update_site_settings', { siteName: temporaryName });
    const during = await call(client, 'site_overview');
    record('update_site_settings applies siteName', during.siteName === temporaryName, during.siteName);
    record('update_site_settings preserves contact', JSON.stringify(during.contact) === originalContact, JSON.stringify(during.contact));
  } finally {
    await call(client, 'update_site_settings', { siteName: originalSiteName });
  }
  const after = await call(client, 'site_overview');
  record('update_site_settings restored siteName', after.siteName === originalSiteName, after.siteName);

  // --- cleanup: only artefacts created by this script --------------------
  const cleanupIds = [bookId, ...importedBooks.map((book) => book.id)];
  for (const id of cleanupIds) {
    await call(client, 'delete_book', { bookId: id, mode: 'soft', confirm: true });
  }
  record('cleanup soft-deleted test books', true, cleanupIds.join(','));

  await client.close();

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    console.log('FAILED:', failed.map((item) => item.name).join(', '));
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('ACCEPTANCE-EXTRA ERROR:', error?.message || error);
  process.exit(1);
});
