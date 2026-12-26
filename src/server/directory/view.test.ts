import assert from "node:assert/strict";
import test from "node:test";
import {
  actionForViewer,
  clampPage,
  DESKTOP_PAGE_SIZE,
  pageFrom,
  ALL_SERVICES,
  pageSizeFrom,
  PHONE_PAGE_SIZE,
  serviceFilterValue,
  shiftMonth,
  statusFilterFrom,
  totalPagesFor,
} from "./view.ts";

test("desktop shows 10 rows and phones 5, and an unknown size falls back to 10", () => {
  assert.equal(DESKTOP_PAGE_SIZE, 10);
  assert.equal(PHONE_PAGE_SIZE, 5);
  assert.equal(pageSizeFrom("5"), 5);
  assert.equal(pageSizeFrom("10"), 10);
  assert.equal(pageSizeFrom("500"), 10);
  assert.equal(pageSizeFrom(undefined), 10);
});

test("the page number is at least 1, and anything that is not a number is page 1", () => {
  assert.equal(pageFrom("3"), 3);
  assert.equal(pageFrom("0"), 1);
  assert.equal(pageFrom("-4"), 1);
  assert.equal(pageFrom("abc"), 1);
  assert.equal(pageFrom(undefined), 1);
});

test("there is always at least one page, and a page past the end is brought back to the last one", () => {
  assert.equal(totalPagesFor(0, 10), 1);
  assert.equal(totalPagesFor(64, 10), 7);
  assert.equal(totalPagesFor(64, 5), 13);
  assert.equal(clampPage(9, 7), 7);
  assert.equal(clampPage(2, 7), 2);
});

test("months shift across year ends, in both directions", () => {
  assert.equal(shiftMonth("2026-12-01", -1), "2026-11-01");
  assert.equal(shiftMonth("2027-01-01", -1), "2026-12-01");
  assert.equal(shiftMonth("2026-12-01", 1), "2027-01-01");
  assert.equal(shiftMonth("2026-03-01", -3), "2025-12-01");
});

test("a specialist's row offers the plan actions; everyone else sees View profile", () => {
  assert.equal(actionForViewer("SPECIALIST", "active"), "open-plan");
  assert.equal(actionForViewer("SPECIALIST", "rollover-due"), "review");
  assert.equal(actionForViewer("ADMIN", "active"), "view-profile");
  assert.equal(actionForViewer("STAFF", "draft"), "view-profile");
});

test("the service filter is one known service, or all services when the link names none that exists", () => {
  const known = ["ot", "speech"];
  assert.equal(ALL_SERVICES, "ALL");
  assert.equal(serviceFilterValue(undefined, known), ALL_SERVICES);
  assert.equal(serviceFilterValue("ot", known), "ot");
  assert.equal(serviceFilterValue(" speech ", known), "speech");
  assert.equal(serviceFilterValue("deleted-id", known), ALL_SERVICES);
});

test("the status filter defaults to active, as the mockup shows", () => {
  assert.equal(statusFilterFrom(undefined), "active");
  assert.equal(statusFilterFrom("inactive"), "inactive");
  assert.equal(statusFilterFrom("all"), "all");
  assert.equal(statusFilterFrom("bogus"), "active");
});
