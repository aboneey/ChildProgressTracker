import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The admin tables switch between a table and stacked cards at one breakpoint. If the
// two queries drift apart, some widths show neither layout correctly. These checks read
// the stylesheet so that drift fails the build instead of reaching a phone.

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");

test("the card layout and the table layout meet at the same 1100px boundary", () => {
  assert.match(css, /@media \(max-width: 1099px\) \{[\s\S]*?\.manage-table thead/);
  assert.match(css, /@media \(min-width: 1100px\) \{\s*\.content:has\(\.manage-head\)/);
});

test("the old 799/800 split is gone, so no width falls between two layouts", () => {
  assert.doesNotMatch(css, /max-width: 799px/);
});

test("the bottom navigation stays on one row on phones and scrolls sideways", () => {
  const nav = css.match(/\.nav \{[^}]*\}/);
  assert.ok(nav, "nav rule not found");
  assert.match(nav[0], /display: flex/);
  assert.match(nav[0], /overflow-x: auto/);
  assert.doesNotMatch(nav[0], /display: grid/);
});

test("the header wraps on narrow screens instead of pushing its buttons off the edge", () => {
  const topbar = css.match(/\.topbar \{[^}]*\}/);
  assert.ok(topbar, "topbar rule not found");
  assert.match(topbar[0], /flex-wrap: wrap/);
});

test("card buttons share each row evenly and can shrink", () => {
  const cards = css.slice(css.indexOf("@media (max-width: 1099px)"), css.indexOf("@media (min-width: 800px)"));
  assert.match(cards, /\.row-actions \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
});

test("card buttons are at least 44px tall, the recommended touch size", () => {
  const cards = css.slice(css.indexOf("@media (max-width: 1099px)"), css.indexOf("@media (min-width: 800px)"));
  // The rule that sets the height is a selector list; it must include the row buttons.
  const rule = cards.match(/([^{}]+)\{\s*min-height: 44px;/);
  assert.ok(rule, "no card rule sets min-height: 44px");
  assert.match(rule[1], /\.row-actions \.button/);
});
