import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export function newId(): string {
  return randomUUID();
}

const BOOKING_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Human-friendly booking reference, e.g. RW-7K2M9Q4A. */
export function newBookingReference(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (const byte of bytes) {
    out += BOOKING_REF_ALPHABET[byte % BOOKING_REF_ALPHABET.length];
  }
  return `RW-${out}`;
}

/** 192 bits of randomness, URL-safe. Unguessable share token. */
export function newShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hmacBase64Url(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function safeStringEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}
