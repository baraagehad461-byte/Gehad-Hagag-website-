import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CONFIG } from './config.js';
import { OWNER_GUIDE, registerResources, registerTools } from './tools.js';

const SERVER_INSTRUCTIONS = `أنت مساعد موقع الكاتب جهاد حجاج (gehadhagag.com). بتساعد جهاد يدير الموقع: إضافة كتب، تعديل بياناتها، رفع PDF والأغلفة، إدارة الأقسام والسلاسل والإعدادات، وتقارير SEO.

قواعد إلزامية:
- ممنوع اختراع أي بيانات كتاب (ناشر، سنة، ISBN، وصف). البيانات تجي من جهاد أو من نص الكتاب نفسه. لو حقل مش معروف سيبه فاضي واسأل جهاد.
- قبل النشر راجع الكتاب بـget_book وتأكد إن الغلاف وPDF والوصف موجودين.
- ابدأ الكتب الجديدة كمسودة (draft) وانشرها بعد المراجعة.
- أي حذف محتاج تأكيد صريح من جهاد.
- استخدم seo_report لمعرفة الناقص قبل أي تحسين.
- بعد أي تغيير مهم استخدم request_reindex لإبلاغ محركات البحث.

دليل المالك متاح كـresource على gehad://owner-guide:
${OWNER_GUIDE}`;

function tokenMatches(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false;
  const left = Buffer.from(candidate, 'utf8');
  const right = Buffer.from(expected, 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function extractPathToken(req: Request): string {
  return typeof req.params.token === 'string' ? req.params.token : '';
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '120mb' }));

app.get('/healthz', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ status: 'ok', service: 'gehad-mcp' });
});

app.get('/', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res
    .type('html')
    .send(
      `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<title>مساعد موقع جهاد حجاج (MCP)</title>
<style>body{font-family:system-ui,"Segoe UI",Tahoma,sans-serif;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;min-height:100vh;margin:0}
main{max-width:560px;padding:32px;background:#1e293b;border-radius:16px;line-height:1.9}
h1{font-size:1.4rem;margin:0 0 12px}code{background:#0f172a;padding:2px 6px;border-radius:6px;direction:ltr;display:inline-block}</style>
<main><h1>خدمة مساعد الموقع (MCP) شغّالة ✅</h1>
<p>دي خدمة Model Context Protocol بتخلي ChatGPT يدير موقع gehadhagag.com: يضيف كتب ويرفع ملفات ويعدّل البيانات والإعدادات.</p>
<p>نقطة الاتصال: <code>/mcp/&lt;token&gt;</code> — استخدم اللينك الكامل اللي معاك من مالك الموقع.</p>
<p>فحص الحالة: <code>/healthz</code></p></main></html>`
    );
});

app.post('/mcp/:token', async (req: Request, res: Response) => {
  if (!tokenMatches(extractPathToken(req), CONFIG.publicToken)) {
    // Deliberately identical to any other unknown path: never reveal that the
    // endpoint exists with a different token.
    return res.status(404).json({ error: 'Not found' });
  }

  let server: McpServer | null = null;
  try {
    server = new McpServer(
      { name: 'gehadhagag-mcp', version: '1.0.0' },
      { instructions: SERVER_INSTRUCTIONS }
    );
    registerTools(server);
    registerResources(server);

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      void transport.close();
      void server?.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP request failed:', error instanceof Error ? error.message : 'unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'تعذر تنفيذ طلب MCP.' });
    } else {
      res.end();
    }
  }
});

// Stateless Streamable HTTP: no server-initiated stream is offered.
app.all('/mcp/:token', (req: Request, res: Response) => {
  res.setHeader('Allow', 'POST');
  if (!tokenMatches(extractPathToken(req), CONFIG.publicToken)) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(405).json({ error: 'استخدم POST على نفس المسار (Streamable HTTP).' });
});

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

const httpServer = app.listen(CONFIG.port, CONFIG.host, () => {
  console.log(`gehad-mcp listening on http://${CONFIG.host}:${CONFIG.port} (api: ${CONFIG.apiBase})`);
});

function shutdown(signal: string) {
  console.log(`gehad-mcp received ${signal}, shutting down`);
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 8_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
