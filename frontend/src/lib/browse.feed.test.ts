import assert from "node:assert/strict";
import test from "node:test";
import { hasPhoto, pickFeatured, pickFresh, sortListings, type SortKey } from "./browse.ts";
import type { Listing } from "./api.ts";

function row(partial: Partial<Listing> & { id: string }): Listing {
  return { title: partial.id, price: 1, created_at: "2026-11-01T00:00:00Z", ...partial };
}

const bare = row({ id: "bare", created_at: "2026-11-20T00:00:00Z", images: [] });
const one = row({ id: "one", created_at: "2026-11-10T00:00:00Z", images: ["a.jpg"] });
const many = row({ id: "many", created_at: "2026-11-05T00:00:00Z", images: ["a.jpg", "b.jpg", "c.jpg", "d.jpg", "e.jpg"] });

test("newest order keeps photo-less listings in place", () => {
  const sorted = sortListings([one, bare, many], "new");
  assert.deepEqual(sorted.map((item) => item.id), ["bare", "one", "many"]);
});

test("photos-first is optional and still keeps every listing", () => {
  const sorted = sortListings([bare, one, many], "photos" as SortKey);
  assert.deepEqual(sorted.map((item) => item.id), ["one", "many", "bare"]);
  assert.equal(sorted.length, 3);
});

test("featured and fresh stay photo-only without dropping the feed set", () => {
  const all = [bare, one, many];
  assert.deepEqual(pickFeatured(all).map((item) => item.id), ["one", "many"]);
  assert.deepEqual(pickFresh(all, 8, Date.parse("2026-11-21T00:00:00Z")).map((item) => item.id), ["one", "many"]);
  assert.equal(hasPhoto(bare), false);
  assert.equal(all.filter((item) => item.id).length, 3);
});
