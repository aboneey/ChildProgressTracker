import assert from "node:assert/strict";
import test from "node:test";
import { normalizeUdid, udidWarning, UDID_LAYOUT_WARNING } from "./udid.ts";

// Builds a UDID from its segments, in the order of the owner's standard.
function udid(parts: { state?: string; district?: string; cmo?: string; type?: string; year?: string; running?: string; checksum?: string }) {
  return [
    parts.state ?? "MH",
    parts.district ?? "04",
    parts.cmo ?? "1",
    parts.type ?? "02",
    parts.year ?? "1995",
    parts.running ?? "012345",
    parts.checksum ?? "6",
  ].join("");
}

test("a UDID with a letter state code, or a numeric one, that has 18 characters is accepted", () => {
  assert.equal(udid({}).length, 18);
  assert.equal(udidWarning(udid({}), null), "");
  assert.equal(udidWarning(udid({ state: "27" }), null), "");
});

test("a UDID is checked without the spaces and letter case that people type", () => {
  assert.equal(normalizeUdid(" mh 04 1 02 1995 012345 6 "), "MH0410219950123456");
  assert.equal(udidWarning(" mh 04 1 02 1995 012345 6 ", null), "");
});

test("no UDID, or a blank one, gives no warning", () => {
  assert.equal(udidWarning("", null), "");
  assert.equal(udidWarning("   ", "2022-05-01"), "");
});

test("a UDID of the wrong length is flagged, including the 17-character mockup sample", () => {
  assert.equal(udidWarning("TS141022022004819", null), UDID_LAYOUT_WARNING);
  assert.equal(udidWarning(udid({}) + "0", null), UDID_LAYOUT_WARNING);
  assert.equal(udidWarning(udid({}).slice(1), null), UDID_LAYOUT_WARNING);
});

test("a segment with the wrong kind of character is flagged", () => {
  assert.equal(udidWarning(udid({ district: "0A" }), null), UDID_LAYOUT_WARNING);
  assert.equal(udidWarning(udid({ running: "01234A" }), null), UDID_LAYOUT_WARNING);
  assert.equal(udidWarning(udid({ state: "M1" }), null), UDID_LAYOUT_WARNING);
});

test("the birth year in the UDID is compared with the date of birth when it is known", () => {
  assert.equal(udidWarning(udid({ year: "1995" }), "1995-03-14"), "");
  assert.match(udidWarning(udid({ year: "1995" }), "2022-05-01"), /does not match the date of birth \(2022\)/);
  assert.equal(udidWarning(udid({ year: "1995" }), null), "");
});
