// Vercel runs api/*.ts as native Node ESM: a relative import without an explicit
// extension ('../src/lib/faq') builds fine but crashes every request at runtime with
// ERR_MODULE_NOT_FOUND (took production down on 2026-11-25). Fail the build instead.
import { readdirSync, readFileSync } from 'node:fs';
const bad = [];
for (const file of readdirSync('api').filter((f) => f.endsWith('.ts'))) {
  const src = readFileSync(`api/${file}`, 'utf8');
  for (const m of src.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
    if (!/\.(js|mjs|json)$/.test(m[1])) bad.push(`api/${file}: ${m[1]}`);
  }
}
if (bad.length) {
  console.error('Relative imports in api/ need an explicit .js extension:\n  ' + bad.join('\n  '));
  process.exit(1);
}
