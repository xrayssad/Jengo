import assert from "node:assert/strict";
import { test } from "node:test";
import { grewIn, totalWaiting } from "./adminInbox";

const c = (verification: number | null, reports: number | null, plans: number | null) => ({ verification, reports, plans });

test("only a rise counts as new work", () => {
  assert.equal(grewIn(c(1, 0, 0), c(2, 0, 0)), "verification");
  assert.equal(grewIn(c(1, 1, 0), c(0, 2, 0)), "reports");
  assert.equal(grewIn(c(2, 0, 0), c(1, 0, 0)), null);
  assert.equal(grewIn(null, c(5, 0, 0)), null);
});

test("an unknown count is neither new work nor part of the total", () => {
  assert.equal(grewIn(c(null, 0, 0), c(3, 0, 0)), null);
  assert.equal(grewIn(c(3, 0, 0), c(null, 0, 0)), null);
  assert.equal(totalWaiting(c(null, 2, 1)), 3);
  assert.equal(totalWaiting(null), 0);
});
