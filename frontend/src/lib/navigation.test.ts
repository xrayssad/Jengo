import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { goBack, goRoot, previousPath, recordPath, resetTrail } from "./navigation.ts";

function fakeRouter() {
  const calls: string[] = [];
  return { calls, push: (h: string) => calls.push(`push ${h}`), replace: (h: string) => calls.push(`replace ${h}`), back: () => calls.push("back") };
}

beforeEach(() => resetTrail());

test("back with no in-app history goes Home", () => {
  recordPath("/plans", "nav");
  const r = fakeRouter();
  goBack(r);
  assert.deepEqual(r.calls, ["replace /home"]);
});

test("back with in-app history uses history", () => {
  recordPath("/home", "nav");
  recordPath("/plans", "nav");
  const r = fakeRouter();
  goBack(r);
  assert.deepEqual(r.calls, ["back"]);
});

test("root tabs push from Home and replace elsewhere", () => {
  recordPath("/home", "nav");
  const r = fakeRouter();
  goRoot(r, "/profile", "/home");
  recordPath("/profile", "nav");
  goRoot(r, "/messages", "/profile");
  recordPath("/messages", "nav");
  assert.deepEqual(r.calls, ["push /profile", "replace /messages"]);
  assert.equal(previousPath(), "/home");
});

test("Home tab steps back when Home is right below, else replaces", () => {
  recordPath("/home", "nav");
  recordPath("/profile", "nav");
  const r = fakeRouter();
  goRoot(r, "/home", "/profile");
  resetTrail();
  recordPath("/plans", "nav");
  goRoot(r, "/home", "/plans");
  assert.deepEqual(r.calls, ["back", "replace /home"]);
});

test("a replace does not grow the trail; a pop trims it", () => {
  recordPath("/home", "nav");
  recordPath("/plans", "nav");
  const r = fakeRouter();
  goRoot(r, "/profile", "/plans");
  recordPath("/profile", "nav");
  assert.equal(previousPath(), "/home");
  recordPath("/home", "pop");
  assert.equal(previousPath(), null);
});
