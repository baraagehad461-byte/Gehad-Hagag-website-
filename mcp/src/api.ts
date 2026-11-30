import { CONFIG } from './config.js';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
  timeoutMs?: number;
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function humanMessageFromPayload(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const candidate = record.error ?? record.message;
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return `فشل الطلب على الـ API (HTTP ${status}).`;
}

/**
 * Calls the backend admin API with the service token.
 * The token never appears in thrown errors or in any response returned upward.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000);

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${CONFIG.serviceToken}`,
      Accept: 'application/json',
    };

    let body: string | FormData | undefined;
    if (options.form) {
      body = options.form;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    const response = await fetch(`${CONFIG.apiBase}${path}`, {
      method: options.method || (body ? 'POST' : 'GET'),
      headers,
      body,
      redirect: 'follow',
      signal: controller.signal,
    });

    const text = await response.text();
    const payload = parseJson(text);

    if (!response.ok) {
      throw new ApiError(response.status, humanMessageFromPayload(payload, response.status));
    }

    return (payload ?? {}) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if ((error as { name?: string })?.name === 'AbortError') {
      throw new ApiError(504, 'انتهت مهلة الاتصال بالـ API. جرّب تاني.');
    }
    throw new ApiError(
      502,
      'تعذر الاتصال بالـ API الداخلي للموقع. تأكد إن الخدمة شغالة وحاول تاني.'
    );
  } finally {
    clearTimeout(timeout);
  }
}

/** Fetches an external file (Google Drive, direct link) with a hard size cap. */
export async function downloadExternalFile(
  url: string,
  maxBytes: number,
  timeoutMs = 120_000
): Promise<{ buffer: Buffer; contentType: string | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { redirect: 'follow', signal: controller.signal });
    if (!response.ok) {
      throw new ApiError(
        400,
        `تعذر تنزيل الملف من الرابط (HTTP ${response.status}). تأكد إن الرابط عام ومتاح للتحميل.`
      );
    }

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > maxBytes) {
      throw new ApiError(
        413,
        `حجم الملف أكبر من الحد المسموح (${Math.round(maxBytes / (1024 * 1024))} ميجابايت).`
      );
    }

    if (!response.body) {
      throw new ApiError(400, 'الرابط رجّع محتوى فارغ.');
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ApiError(
          413,
          `حجم الملف أكبر من الحد المسموح (${Math.round(maxBytes / (1024 * 1024))} ميجابايت).`
        );
      }
      chunks.push(value);
    }

    return {
      buffer: Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))),
      contentType: response.headers.get('content-type'),
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if ((error as { name?: string })?.name === 'AbortError') {
      throw new ApiError(504, 'انتهت مهلة تنزيل الملف.');
    }
    throw new ApiError(400, 'تعذر تنزيل الملف من الرابط المطلوب.');
  } finally {
    clearTimeout(timeout);
  }
}

/** Normalises a Google Drive "view" link into a direct download link. */
export function normaliseGoogleDriveUrl(rawUrl: string): string {
  const url = rawUrl.trim();
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) {
    return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
  }
  const openMatch = url.match(/drive\.google\.com\/open\?(?:.*&)?id=([a-zA-Z0-9_-]+)/);
  if (openMatch) {
    return `https://drive.google.com/uc?export=download&id=${openMatch[1]}`;
  }
  return url;
}
