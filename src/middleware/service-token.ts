import crypto from 'node:crypto';

/**
 * Machine-to-machine service identity (used by the MCP server).
 *
 * This module is intentionally dependency-free (only `node:crypto`) so the
 * token comparison can be unit-tested without loading the database or Firebase.
 *
 * Security notes:
 * - The token is compared with `timingSafeEqual` on equal-length buffers.
 * - When `MCP_SERVICE_TOKEN` is empty/absent the whole service path is disabled
 *   and every request keeps the original Firebase-only behaviour.
 * - A non-matching token is NOT rejected here: the caller falls through to the
 *   exact same Firebase verification path as before.
 */

export const MCP_SERVICE_UID = 'mcp-service';
export const MCP_SERVICE_DISPLAY_NAME = 'مساعد الموقع الآلي (MCP)';

export function getConfiguredServiceToken(): string {
  return (process.env.MCP_SERVICE_TOKEN || '').trim();
}

export function matchesServiceToken(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false;
  const candidateBuffer = Buffer.from(candidate, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  if (candidateBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(candidateBuffer, expectedBuffer);
}
