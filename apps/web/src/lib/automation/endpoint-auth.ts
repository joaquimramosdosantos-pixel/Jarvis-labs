import { timingSafeEqual } from 'node:crypto';

export function isValidWorkerAuthorization(header: string | null, secret: string) {
  if (!header?.startsWith('Bearer ') || secret.length < 32) return false;
  const received = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return received.length === expected.length && timingSafeEqual(received, expected);
}
