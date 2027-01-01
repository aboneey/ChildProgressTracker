import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// These checks read the real theme file and the app's stylesheet and layout. Colour contrast is
// computed from the tokens (WCAG 2.1: 4.5:1 for text, 3:1 for large text and UI boundaries).

const theme = readFileSync(new URL("./evolution-cdc-theme.css", import.meta.url), "utf8");
const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

const tokens = new Map<string, string>();
for (const match of theme.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  tokens.set(match[1], match[2]);
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function token(name: string): string {
  const value = tokens.get(name);
  assert.ok(value, `theme has no token --color-${name}`);
  return value;
}

// [foreground, background, minimum ratio, why]
const PAIRS: [string, string, number, string][] = [
  ["white", "primary-600", 4.5, "primary buttons"],
  ["white", "success-700", 4.5, "confirm buttons (replaces success-600, which is 3.30:1)"],
  ["white", "slate-900", 4.5, "top bar and table headers"],
  ["slate-800", "white", 4.5, "body text"],
  ["slate-800", "slate-100", 4.5, "menu hover"],
  ["slate-600", "white", 4.5, "labels and muted text"],
  ["slate-600", "slate-50", 4.5, "labels on the page background"],
  ["slate-700", "white", 4.5, "chip text"],
  ["primary-800", "white", 4.5, "back links"],
  ["primary-800", "primary-50", 4.5, "current nav item and notices"],
  ["primary-900", "primary-50", 4.5, "selected chip text"],
  ["primary-800", "primary-100", 4.5, "in-progress badge"],
  ["danger-800", "white", 4.5, "error text and delete buttons"],
  ["danger-800", "danger-100", 4.5, "rollover-due badge"],
  ["success-800", "success-100", 4.5, "active and achieved badges"],
  ["warning-800", "warning-100", 4.5, "with-support and draft badges"],
  ["info-700", "info-100", 4.5, "branch tag"],
  ["indigo-800", "indigo-100", 4.5, "catalogue goal badge"],
  ["purple-800", "purple-100", 4.5, "AI draft badge"],
  ["slate-600", "slate-100", 4.5, "paused label on the grey footer"],
  ["slate-200", "slate-900", 4.5, "top navigation links on the dark bar"],
  ["slate-300", "slate-900", 4.5, "meta text in the child record header"],
  // Non-text contrast (WCAG 1.4.11): control borders and the focus ring need 3:1.
  ["slate-500", "white", 3, "input and secondary-button borders"],
  ["slate-400", "slate-900", 3, "sign-out and user-menu borders on the dark bar"],
  ["primary-600", "white", 3, "focus ring"],
  // Large text (the KPI numbers, 22px bold) sits on the KPI card's primary-50 background.
  ["primary-700", "primary-50", 3, "KPI number: primary"],
  ["success-700", "primary-50", 3, "KPI number: success"],
  ["success-600", "primary-50", 3, "goals achieved on the plan summary card"],
  ["slate-600", "slate-100", 4.5, "service tabs"],
  ["primary-700", "primary-50", 4.5, "add or remove goals button"],
  ["warning-800", "primary-50", 3, "KPI number: warning"],
  ["danger-600", "primary-50", 3, "KPI number: danger"],
];

for (const [fg, bg, min, why] of PAIRS) {
  test(`${fg} on ${bg} meets ${min}:1 (${why})`, () => {
    const fgHex = fg === "white" ? "#ffffff" : token(fg);
    const bgHex = bg === "white" ? "#ffffff" : token(bg);
    const ratio = contrast(fgHex, bgHex);
    assert.ok(ratio >= min, `${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${min}:1`);
  });
}

test("the success-600 confirm colour is deliberately not used for white text (it fails AA)", () => {
  assert.ok(contrast("#ffffff", token("success-600")) < 4.5);
  assert.doesNotMatch(globals, /background:\s*var\(--color-success-600\)/);
});

test("the app's palette is mapped onto the theme tokens, not the old cream and green values", () => {
  assert.match(globals, /--bg:\s*var\(--color-slate-50\)/);
  assert.match(globals, /--accent:\s*var\(--color-primary-600\)/);
  assert.match(globals, /--chrome:\s*var\(--color-slate-900\)/);
  assert.match(globals, /--control-line:\s*var\(--color-slate-500\)/);
  for (const old of ["#1f4d45", "#f4f1ea", "#fffdf8", "#7a2e24", "#e4c7c2", "Segoe UI"]) {
    assert.ok(!globals.includes(old), `${old} is still in globals.css`);
  }
});

test("the theme is loaded before the app's stylesheet, so the tokens exist when the app uses them", () => {
  const themeAt = layout.indexOf("evolution-cdc-theme.css");
  const appAt = layout.indexOf("./globals.css");
  assert.ok(themeAt >= 0 && appAt > themeAt, "theme must be imported before globals.css");
});

const THEME_CLASSES = [
  "kpi-card",
  "progress-track",
  "progress-fill--in-progress",
  "progress-fill--achieved",
  "progress-fill--with-support",
  "badge-status--achieved",
  "badge-status--in-progress",
  "badge-status--with-support",
  "badge-status--rollover-due",
  "badge-goal-catalog",
  "badge-goal-custom",
  "badge-ai-draft",
];

for (const name of THEME_CLASSES) {
  test(`the theme defines .${name}, which the shared components use`, () => {
    assert.ok(theme.includes(`.${name}`), `.${name} is not in the theme file`);
  });
}
