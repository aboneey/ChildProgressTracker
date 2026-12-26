import assert from "node:assert/strict";
import test from "node:test";
import { createLoginThrottle } from "./login-throttle.ts";
import { sessionExpired } from "./session-policy.ts";

const minute = 60 * 1000;
const hour = 60 * minute;

test("a session expires after the idle gap", () => {
  const createdAt = new Date("2026-11-28T09:00:00Z");
  const lastSeenAt = new Date("2026-11-28T09:10:00Z");
  assert.equal(
    sessionExpired({
      createdAt,
      lastSeenAt,
      now: new Date("2026-11-28T09:40:00Z"),
      idleMs: 30 * minute,
      maxMs: 12 * hour,
    }),
    true,
  );
});

test("activity inside the idle window keeps the session", () => {
  const createdAt = new Date("2026-11-28T09:00:00Z");
  assert.equal(
    sessionExpired({
      createdAt,
      lastSeenAt: new Date("2026-11-28T09:20:00Z"),
      now: new Date("2026-11-28T09:40:00Z"),
      idleMs: 30 * minute,
      maxMs: 12 * hour,
    }),
    false,
  );
});

test("a session ends at the absolute limit even with activity", () => {
  const createdAt = new Date("2026-11-28T09:00:00Z");
  assert.equal(
    sessionExpired({
      createdAt,
      lastSeenAt: new Date("2026-11-28T20:59:00Z"),
      now: new Date("2026-11-28T21:00:00Z"),
      idleMs: 30 * minute,
      maxMs: 12 * hour,
    }),
    true,
  );
});

test("login attempts block after the limit inside the window", () => {
  const throttle = createLoginThrottle(2, 1000);
  assert.equal(throttle.blocked("a@center.local", 0), false);
  throttle.record("a@center.local", 0);
  throttle.record("a@center.local", 10);
  assert.equal(throttle.blocked("a@center.local", 20), true);
  assert.equal(throttle.blocked("a@center.local", 2000), false);
});
