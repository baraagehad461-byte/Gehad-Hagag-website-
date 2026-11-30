import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const signingKey = randomBytes(32);
const lifetimeMs = 10 * 60_000;

function signature(bookId: number, expires: string): Buffer {
  return createHmac('sha256', signingKey).update(`${bookId}:${expires}`).digest();
}

export function createPdfPreviewTicket(bookId: number): string {
  const expires = String(Date.now() + lifetimeMs);
  return `${expires}.${signature(bookId, expires).toString('base64url')}`;
}

export function isValidPdfPreviewTicket(bookId: number, ticket: unknown): boolean {
  if (typeof ticket !== 'string' || !/^\d{13}\.[\w-]{43}$/.test(ticket)) return false;
  const [expires, encoded] = ticket.split('.');
  const supplied = Buffer.from(encoded, 'base64url');
  return Number(expires) > Date.now()
    && supplied.length === 32
    && timingSafeEqual(supplied, signature(bookId, expires));
}
