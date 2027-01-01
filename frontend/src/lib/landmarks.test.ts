import assert from "node:assert/strict";
import test from "node:test";
import { inTanzania } from "./geo.ts";
import { LANDMARKS, NEAR_KM, isNear, kmText, landmass, nearbyServices } from "./landmarks.ts";
import en from "../locales/en.json" with { type: "json" };
import sw from "../locales/sw.json" with { type: "json" };

const names = (lat: number, lng: number) => Object.fromEntries(nearbyServices({ lat, lng }).map((p) => [p.kind, p.en]));

test("every place is in Tanzania", () => {
  for (const place of LANDMARKS) assert.ok(inTanzania(place.lat, place.lng), place.en);
});

test("Stone Town sees its own airport, port and offices", () => {
  assert.deepEqual(names(-6.163, 39.19), { airport: "Zanzibar (ZNZ) Airport", port: "Zanzibar port", town: "Stone Town", gov: "Zanzibar ministries" });
});

test("islands and mainland never see each other across the sea", () => {
  assert.equal(names(-5.7272, 39.2992).airport, "Zanzibar (ZNZ) Airport");
  assert.equal(names(-5.244, 39.7685).airport, "Pemba Airport");
  assert.equal(names(-6.4422, 38.9062).airport, "Dar es Salaam (JNIA) Airport");
  assert.equal(names(-5.0649, 39.1052).port, "Tanga port");
  assert.equal(landmass({ lat: -7.9114, lng: 39.6672 }), "mafia");
  assert.equal(landmass({ lat: -6.82, lng: 39.29 }), "mainland");
});

test("a remote place shows nothing rather than something far away", () => {
  assert.deepEqual(nearbyServices({ lat: -7.5, lng: 33.5 }), []);
});

test("the near filter keeps its stated distance", () => {
  assert.equal(isNear({ lat: -6.2, lng: 39.22 }, "airport"), true);
  assert.equal(isNear({ lat: -5.7272, lng: 39.2992 }, "airport"), false);
  for (const [kind, km] of Object.entries(NEAR_KM)) {
    for (const words of [en, sw] as Record<string, string>[]) assert.match(words[`fit.filter.near_${kind}`], new RegExp(`\\b${km} km`));
  }
});

test("distances read naturally", () => {
  assert.equal(kmText(0.4), "< 1 km");
  assert.equal(kmText(3.26), "≈ 3.3 km");
  assert.equal(kmText(54.6), "≈ 55 km");
});
