// Encryption at rest for the sensitive proforma fields: UDID, contact number and address (decision C9).
// Each value is encrypted with AES-256-GCM under the key in FIELD_ENCRYPTION_KEY, which holds 32 random
// bytes in base64. Every value gets its own random nonce, so the same input never gives the same stored
// text. The stored form is "v1:<nonce>:<tag>:<ciphertext>", all base64, so the format can change later.
//
// Losing the key makes these values unreadable. Keep a copy somewhere other than the database.
// No database or framework imports, so these rules can be tested on their own.

import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { normalizeUdid } from "./udid.ts";

export const FIELD_KEY_ENV = "FIELD_ENCRYPTION_KEY";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const UDID_HASH_INFO = "child-progress-tracker udid hash v1";

export function fieldKeyFrom(raw: string | undefined): Buffer {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") {
    throw new Error(`${FIELD_KEY_ENV} is not set. Generate one with "openssl rand -base64 32".`);
  }
  const key = Buffer.from(trimmed, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(`${FIELD_KEY_ENV} must decode to ${KEY_BYTES} bytes. Generate one with "openssl rand -base64 32".`);
  }
  return key;
}

// The key is read only when there is a value to protect, so an empty field needs no key.
function keyOrEnv(key: Buffer | undefined): Buffer {
  return key ?? fieldKeyFrom(process.env[FIELD_KEY_ENV]);
}

export function encryptField(value: string | null, key?: Buffer): string | null {
  if (value === null) {
    return null;
  }
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, keyOrEnv(key), nonce);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [VERSION, nonce.toString("base64"), cipher.getAuthTag().toString("base64"), ciphertext.toString("base64")].join(
    ":",
  );
}

// A UDID is unique per child and must be searchable, but its encrypted form changes every time it is
// written. This keyed hash does not: the same UDID always gives the same hash, and it cannot be reversed
// without the key. The hash key is derived from the field key, so there is only one secret to keep.
export function udidHashOf(udid: string | null, key?: Buffer): string | null {
  if (udid === null) {
    return null;
  }
  const normalized = normalizeUdid(udid);
  if (normalized === "") {
    return null;
  }
  const hashKey = Buffer.from(hkdfSync("sha256", keyOrEnv(key), Buffer.alloc(0), UDID_HASH_INFO, KEY_BYTES));
  return createHmac("sha256", hashKey).update(normalized, "utf8").digest("hex");
}

export function decryptField(stored: string | null, key?: Buffer): string | null {
  if (stored === null) {
    return null;
  }
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("A stored value is not in a format this version can read.");
  }
  const [, nonce, tag, ciphertext] = parts;
  try {
    const decipher = createDecipheriv(ALGORITHM, keyOrEnv(key), Buffer.from(nonce, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("A stored value could not be decrypted. The key may be wrong, or the value may have been altered.");
  }
}
