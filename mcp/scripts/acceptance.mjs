#!/usr/bin/env node
/**
 * Stage/production acceptance test driven through the real MCP client.
 * Creates only its own temporary artefacts and removes them before exiting.
 *
 * Usage:
 *   MCP_URL="https://.../mcp/<token>" API_BASE="http://127.0.0.1:18140" \
 *     node scripts/acceptance.mjs
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const MCP_URL = process.env.MCP_URL;
const API_BASE = (process.env.API_BASE || 'http://127.0.0.1:18140').replace(/\/+$/, '');
if (!MCP_URL) {
  console.error('MCP_URL is required');
  process.exit(2);
}

const stamp = Date.now().toString(36);
const categoryName = `قسم تجريبي — للاختبار MCP ${stamp}`;
const bookTitle = `كتاب اختبار MCP ${stamp}`;

const TINY_PDF = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >>
endobj
trailer
<< /Size 4 /Root 1 0 R >>
%%EOF
`;

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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

async function publicBootstrap() {
  const response = await fetch(`${API_BASE}/api/public/bootstrap`);
  if (!response.ok) throw new Error(`bootstrap HTTP ${response.status}`);
  return response.json();
}

async function main() {
  const client = new Client({ name: 'gehad-mcp-acceptance', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL)));

  const tools = await client.listTools();
  record('tools/list', tools.tools.length === 21, `${tools.tools.length} tools`);

  const resources = await client.listResources();
  record(
    'resources/list',
    resources.resources.some((resource) => resource.uri === 'gehad://owner-guide'),
    resources.resources.map((resource) => resource.uri).join(',')
  );

  // --- Category lifecycle -------------------------------------------------
  const created = payloadOf(
    await client.callTool({ name: 'create_category', arguments: { name: categoryName, description: 'اختبار مؤقت' } })
  );
  const categoryId = created.categoryId;
  record('create_category', Boolean(categoryId) && !created.raw, `id=${categoryId}`);

  let bootstrap = await publicBootstrap();
  record(
    'category appears in public bootstrap',
    bootstrap.categories.some((category) => category.id === categoryId),
    `${bootstrap.categories.length} categories`
  );

  const deleted = payloadOf(
    await client.callTool({ name: 'delete_category', arguments: { categoryId } })
  );
  record('delete_category', deleted.ok === true, JSON.stringify(deleted));

  bootstrap = await publicBootstrap();
  record(
    'category removed from public bootstrap',
    !bootstrap.categories.some((category) => category.id === categoryId),
    `${bootstrap.categories.length} categories`
  );

  // --- Book lifecycle -----------------------------------------------------
  const bookCreated = payloadOf(
    await client.callTool({
      name: 'create_book',
      arguments: {
        title: bookTitle,
        shortDescription: 'كتاب اختبار مؤقت تم إنشاؤه ومسحه تلقائيًا.',
        fullDescription: 'كتاب اختبار مؤقت. '.repeat(60),
        publisher: 'اختبار',
        publicationYear: 2026,
        pageCount: 1,
        status: 'draft',
        allowReading: true,
        allowDownload: true,
      },
    })
  );
  const bookId = bookCreated.bookId;
  record('create_book (draft)', Boolean(bookId), `id=${bookId}`);

  const cover = payloadOf(
    await client.callTool({
      name: 'upload_book_cover',
      arguments: { bookId, imageBase64: TINY_PNG_BASE64, filename: 'test-cover.png' },
    })
  );
  const coverPath = cover.coverUrl;
  record('upload_book_cover', Boolean(coverPath), coverPath);
  if (coverPath) {
    const coverResponse = await fetch(`${API_BASE}${coverPath}`);
    record(
      'cover is served by /uploads',
      coverResponse.status === 200 && (coverResponse.headers.get('content-type') || '').includes('image/png'),
      `${coverResponse.status} ${coverResponse.headers.get('content-type')}`
    );
  }

  const pdf = payloadOf(
    await client.callTool({
      name: 'upload_book_file',
      arguments: {
        bookId,
        pdfBase64: Buffer.from(TINY_PDF, 'utf8').toString('base64'),
        filename: 'test.pdf',
        allowReading: true,
        allowDownload: true,
      },
    })
  );
  record('upload_book_file', Boolean(pdf.pdfFileId), `fileId=${pdf.pdfFileId}`);

  const book = payloadOf(await client.callTool({ name: 'get_book', arguments: { bookId } }));
  record(
    'get_book reflects cover + pdf',
    Boolean(book.coverUrl) && Boolean(book.pdfFileId),
    `cover=${book.coverUrl} pdfFileId=${book.pdfFileId}`
  );

  const published = payloadOf(await client.callTool({ name: 'publish_book', arguments: { bookId } }));
  record('publish_book', published.book?.status === 'published', published.book?.status);
  bootstrap = await publicBootstrap();
  record(
    'published book visible publicly',
    bootstrap.books.some((item) => item.id === bookId),
    `${bootstrap.books.length} published books`
  );

  const unpublished = payloadOf(await client.callTool({ name: 'unpublish_book', arguments: { bookId } }));
  record('unpublish_book', unpublished.book?.status === 'draft', unpublished.book?.status);
  bootstrap = await publicBootstrap();
  record(
    'unpublished book hidden publicly',
    !bootstrap.books.some((item) => item.id === bookId),
    `${bootstrap.books.length} published books`
  );

  const seo = payloadOf(await client.callTool({ name: 'seo_report', arguments: {} }));
  const seoRow = (seo.books || []).find((row) => row.id === bookId);
  record('seo_report covers the test book', Boolean(seoRow), seoRow ? seoRow.missing.join(' | ') : 'missing row');

  const removed = payloadOf(
    await client.callTool({ name: 'delete_book', arguments: { bookId, mode: 'soft', confirm: true } })
  );
  record('delete_book soft', removed.ok === true, removed.message || '');

  const after = payloadOf(await client.callTool({ name: 'get_book', arguments: { bookId } }));
  record('soft-deleted book still readable by id', after.deleted === true, `deleted=${after.deleted}`);

  await client.close();

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    console.log('FAILED:', failed.map((item) => item.name).join(', '));
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('ACCEPTANCE ERROR:', error?.message || error);
  process.exit(1);
});
