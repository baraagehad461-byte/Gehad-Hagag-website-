import assert from 'node:assert/strict';
import {
  getConfiguredServiceToken,
  matchesServiceToken,
} from '../src/middleware/service-token.ts';

let passed = 0;
function check(label: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok ${passed} - ${label}`);
}

const TOKEN = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

check('exact match returns true', () => {
  assert.equal(matchesServiceToken(TOKEN, TOKEN), true);
});

check('same-length different token returns false', () => {
  const other = TOKEN.slice(0, -1) + (TOKEN.endsWith('0') ? '1' : '0');
  assert.equal(matchesServiceToken(other, TOKEN), false);
});

check('shorter token returns false', () => {
  assert.equal(matchesServiceToken(TOKEN.slice(0, 32), TOKEN), false);
});

check('longer token returns false', () => {
  assert.equal(matchesServiceToken(TOKEN + 'x', TOKEN), false);
});

check('empty candidate returns false', () => {
  assert.equal(matchesServiceToken('', TOKEN), false);
});

check('empty expected returns false', () => {
  assert.equal(matchesServiceToken(TOKEN, ''), false);
});

check('both empty returns false', () => {
  assert.equal(matchesServiceToken('', ''), false);
});

check('configured token is trimmed', () => {
  const previous = process.env.MCP_SERVICE_TOKEN;
  process.env.MCP_SERVICE_TOKEN = `  ${TOKEN}  `;
  try {
    assert.equal(getConfiguredServiceToken(), TOKEN);
  } finally {
    if (previous === undefined) delete process.env.MCP_SERVICE_TOKEN;
    else process.env.MCP_SERVICE_TOKEN = previous;
  }
});

check('unset configured token is empty', () => {
  const previous = process.env.MCP_SERVICE_TOKEN;
  delete process.env.MCP_SERVICE_TOKEN;
  try {
    assert.equal(getConfiguredServiceToken(), '');
    assert.equal(matchesServiceToken(TOKEN, getConfiguredServiceToken()), false);
  } finally {
    if (previous !== undefined) process.env.MCP_SERVICE_TOKEN = previous;
  }
});

console.log(`service-token matcher: ${passed}/9 OK`);
