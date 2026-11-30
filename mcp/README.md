# gehad-mcp

MCP server (Model Context Protocol, Streamable HTTP) يخلي ChatGPT يدير موقع
`gehadhagag.com` من خلال الـAPI الإداري، من غير حساب Firebase.

## المعمارية

```
ChatGPT ──HTTPS──> Caddy (gehad-mcp.*.sslip.io)
                        └──> gehad-mcp.service (127.0.0.1:18175)
                                 └── Bearer MCP_SERVICE_TOKEN ──> backend API (127.0.0.1:18142)
```

- نقطة الاتصال العامة: `POST /mcp/<MCP_PUBLIC_TOKEN>` (stateless، بدون session).
- `GET /healthz` و`GET /` صفحة عربية.
- التوكن الداخلي (`MCP_SERVICE_TOKEN`) لازم يطابق نفس القيمة في `compose.env`
  الخاصة بالـbackend، والـbackend بيحوّله لمستخدم `mcp-service` بدور `admin`.
- التوكن العام (`MCP_PUBLIC_TOKEN`) هو الجزء السري من مسار الـURL.

## الأدوات (21 أداة مسجّلة تغطي كل المطلوب)

`site_overview`, `list_books`, `get_book`, `create_book`, `update_book`,
`upload_book_file`, `upload_book_cover`, `publish_book`, `unpublish_book`,
`delete_book`, `list_categories`, `create_category`, `update_category`,
`delete_category`, `list_series`, `create_series`, `update_site_settings`,
`update_author_profile`, `import_books`, `seo_report`, `request_reindex`.

(المجموع الفعلي 21 أداة مسجّلة — كل أدوات الإدارة المطلوبة.)

Resource: `gehad://owner-guide` (دليل عربي + قاعدة «ممنوع اختراع بيانات»).

## التطوير

```sh
cd mcp
npm install
npm run typecheck
npm run build          # tsc -> dist/
node dist/index.js     # يحتاج متغيرات .env
```

دليل المتغيرات: `.env.example`.

## الاختبار

```sh
# وحدة مقارنة التوكن (بدون DB/Firebase)
node --experimental-strip-types test/service-token.test.ts

# عميل MCP حقيقي ضد الخدمة الشغالة
cd mcp && node scripts/smoke-test.mjs https://HOST/mcp/TOKEN site_overview '{}'
```

## النشر

systemd unit وCaddy block جاهزين في `mcp/deploy/`، والتوثيق الكامل في
`docs/MCP-OWNER-GUIDE-AR.md` و`deploy/README.md`.
