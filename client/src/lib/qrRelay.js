/**
 * Air-Gapped QR Relay codec & verifier.
 * Encodes a compact (<1 KB) Ed25519-signed alert entry as `ZS1:<base64url>` so it can be
 * shared via QR code or offline paste and verified locally via WebCrypto with zero internet.
 */
import { byteLength, canonicalize } from '@zerosignal/shared';
import { verifySigned } from './alertCache.js';

export const QR_PREFIX = 'ZS1:';

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u) {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64u.length / 4) * 4, '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Encode `{ payload, signature }` into a compact QR-ready token (`ZS1:...`). */
export function encodeQrBundle(entry) {
  if (!entry?.payload || !entry?.signature) {
    throw new Error('Both signed payload and signature are required for QR relay');
  }
  const json = canonicalize({ p: entry.payload, s: entry.signature });
  const token = `${QR_PREFIX}${toBase64Url(json)}`;
  return { token, bytes: byteLength(token) };
}

/** Decode a `ZS1:...` string back into `{ payload, signature }`. */
export function decodeQrBundle(token) {
  if (typeof token !== 'string' || !token.trim().startsWith(QR_PREFIX)) {
    throw new Error('Invalid ZeroSignal QR relay token (expected ZS1: prefix)');
  }
  const raw = token.trim().slice(QR_PREFIX.length);
  const parsed = JSON.parse(fromBase64Url(raw));
  if (!parsed?.p || typeof parsed.s !== 'string') {
    throw new Error('Malformed QR relay bundle');
  }
  return { payload: parsed.p, signature: parsed.s };
}

/** Decode and verify a QR relay token offline using WebCrypto Ed25519 (or injected verifier). */
export async function verifyQrBundle(token, verifyFn = verifySigned) {
  const entry = decodeQrBundle(token);
  const status = await verifyFn(entry);
  return { entry, status };
}
