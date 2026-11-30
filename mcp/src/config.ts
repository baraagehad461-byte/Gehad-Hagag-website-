/**
 * Runtime configuration for the gehadhagag.com MCP server.
 *
 * Secrets are read from the environment only (systemd EnvironmentFile with
 * mode 0600). They are never logged and never returned to an MCP client.
 */

function required(name: string): string {
  const value = (process.env[name] || '').trim();
  if (!value) {
    throw new Error(`متغير البيئة ${name} مطلوب لتشغيل خدمة MCP.`);
  }
  return value;
}

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

export const CONFIG = {
  port: Number(process.env.PORT || 18175),
  host: (process.env.HOST || '127.0.0.1').trim(),

  /** Internal backend API (the Docker container on loopback). */
  apiBase: withoutTrailingSlash(
    (process.env.GEHAD_API_BASE || 'http://127.0.0.1:18142').trim()
  ),

  /** Firebase-free service token used as a Bearer token against the backend. */
  serviceToken: required('MCP_SERVICE_TOKEN'),

  /** Secret path segment of the public MCP endpoint (/mcp/<token>). */
  publicToken: required('MCP_PUBLIC_TOKEN'),

  /** Public frontend origin used to build human-facing links. */
  siteUrl: withoutTrailingSlash((process.env.MCP_SITE_URL || 'https://gehadhagag.com').trim()),

  /** Public API origin, used to turn /uploads/... paths into absolute URLs. */
  apiPublicUrl: withoutTrailingSlash(
    (process.env.MCP_PUBLIC_API_URL || 'https://gehad-api.169-58-168-29.sslip.io').trim()
  ),

  /** IndexNow key file name and host. */
  indexNowKey: (process.env.INDEXNOW_KEY || 'ead71b6a07cd6e1cff4d7552615babf2').trim(),
  indexNowHost: (process.env.INDEXNOW_HOST || 'gehadhagag.com').trim(),
} as const;

export function publicSiteUrl(path: string): string {
  return `${CONFIG.siteUrl}${path.startsWith('/') ? path : `/${path}`}`;
}

export function publicAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('/uploads/')) return `${CONFIG.apiPublicUrl}${path}`;
  return path;
}
