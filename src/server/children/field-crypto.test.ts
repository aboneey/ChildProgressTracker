import assert from "node:assert/strict";
import test from "node:test";
import { decryptField, encryptField, FIELD_KEY_ENV, fieldKeyFrom, udidHashOf } from "./field-crypto.ts";
import { normalizeUdid } from "./udid.ts";

const key = Buffer.alloc(32, 7);
const otherKey = Buffer.alloc(32, 9);

test("a value comes back unchanged after it is encrypted", () => {
  const plain = "TS141022022004819";
  assert.equal(decryptField(encryptField(plain, key), key), plain);
  const address = "Plot 12, Attapur Road, Hyderabad \u2014 500048";
  assert.equal(decryptField(encryptField(address, key), key), address);
});

test("the stored text does not show the value, and is different each time it is written", () => {
  const first = encryptField("9876543210", key);
  const second = encryptField("9876543210", key);
  assert.ok(first && second);
  assert.equal(first.includes("9876543210"), false);
  assert.notEqual(first, second);
  assert.match(first, /^v1:[^:]+:[^:]+:[^:]+$/);
});

test("an empty field stays empty, and needs no key", () => {
  assert.equal(encryptField(null, key), null);
  assert.equal(decryptField(null, key), null);
  assert.equal(encryptField(null), null);
  assert.equal(decryptField(null), null);
});

test("a value read with the wrong key is refused, not returned as garbage", () => {
  const stored = encryptField("9876543210", key);
  assert.throws(() => decryptField(stored, otherKey), /could not be decrypted/);
});

test("a stored value that has been altered is refused", () => {
  const stored = encryptField("9876543210", key) ?? "";
  const [version, nonce, tag, ciphertext] = stored.split(":");
  const flipped = Buffer.from(ciphertext, "base64");
  flipped[0] ^= 1;
  const altered = [version, nonce, tag, flipped.toString("base64")].join(":");
  assert.throws(() => decryptField(altered, key), /could not be decrypted/);
});

test("a value in an unknown format is refused", () => {
  assert.throws(() => decryptField("not-encrypted", key), /not in a format/);
  assert.throws(() => decryptField("v2:a:b:c", key), /not in a format/);
});

test("a UDID is compared without spaces and letter case", () => {
  assert.equal(normalizeUdid(" ts14 1022 0220 04819 "), "TS141022022004819");
  assert.equal(udidHashOf("ts141022022004819", key), udidHashOf("TS141022022004819", key));
  assert.equal(udidHashOf("TS14 1022022004819", key), udidHashOf("TS141022022004819", key));
});

test("the UDID hash is the same for the same UDID and different for another, and hides the UDID", () => {
  const hash = udidHashOf("TS141022022004819", key);
  assert.match(hash ?? "", /^[0-9a-f]{64}$/);
  assert.equal(hash, udidHashOf("TS141022022004819", key));
  assert.notEqual(hash, udidHashOf("TS141022022004810", key));
  assert.equal(hash?.includes("TS141022022004819"), false);
});

test("the UDID hash depends on the field key, so a copied database alone cannot be searched", () => {
  assert.notEqual(udidHashOf("TS141022022004819", key), udidHashOf("TS141022022004819", otherKey));
});

test("no UDID, or a blank one, has no hash and needs no key", () => {
  assert.equal(udidHashOf(null, key), null);
  assert.equal(udidHashOf("   ", key), null);
  assert.equal(udidHashOf(null), null);
});

test("the key must be set and must be 32 bytes", () => {
  assert.throws(() => fieldKeyFrom(undefined), new RegExp(FIELD_KEY_ENV));
  assert.throws(() => fieldKeyFrom("   "), new RegExp(FIELD_KEY_ENV));
  assert.throws(() => fieldKeyFrom(Buffer.alloc(16, 1).toString("base64")), /32 bytes/);
  assert.equal(fieldKeyFrom(Buffer.alloc(32, 1).toString("base64")).length, 32);
});
