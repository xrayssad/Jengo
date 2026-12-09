import assert from "node:assert/strict";
import test from "node:test";
import { plotFit } from "./fit.ts";
import { activeCount, EMPTY_FILTERS, fromQuery, looksLikePlanSearch, toggle, toQuery } from "./filters.ts";
import { emptyDraft, firstBadStep, fromPlan, stepErrors, toPayload } from "./wizard.ts";
import { friendlyError } from "./errors.ts";
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, attachmentProblem } from "./attachments.ts";

const house = { footprint_w: 12, footprint_d: 10 };

test("fit checker: fits, tight and does not fit", () => {
  assert.equal(plotFit(20, 30, house).verdict, "fits");
  assert.equal(plotFit(15.2, 14.6, house).verdict, "tight");
  assert.equal(plotFit(10, 10, house).verdict, "no");
});

test("fit checker turns the house when that helps", () => {
  const result = plotFit(14, 40, { footprint_w: 20, footprint_d: 10 });
  assert.equal(result.rotated, true);
  assert.equal(result.verdict, "fits");
  assert.deepEqual(result.footprint, { w: 10, d: 20 });
});

test("fit checker uses custom setbacks and handles missing numbers", () => {
  assert.equal(plotFit(13, 11, house, { front: 0, rear: 0, side: 0 }).verdict, "fits");
  assert.equal(plotFit("", 10, house).verdict, "unknown");
  assert.equal(plotFit(20, 20, {}).verdict, "unknown");
  assert.equal(plotFit(20, 30, { min_plot_w: 15, min_plot_d: 25 }).verdict, "fits");
  assert.equal(plotFit("15,5", 30, house).plot?.w, 15.5);
});

test("fit checker matches the server's buildable box", () => {
  const result = plotFit(15, 20, house);
  assert.deepEqual(result.buildable, { w: 12, d: 15.5 });
  assert.equal(result.margin, 2);
  assert.equal(result.rotated, true);
  assert.equal(result.verdict, "fits");
});

test("filters round-trip through the URL", () => {
  const filters = { ...EMPTY_FILTERS, bedrooms: 3, style: ["bungalow", "modern"], boq: true, plot_w: 15, plot_d: 20, sort: "price_asc" as const, region: "Unguja" };
  const back = fromQuery(new URLSearchParams(toQuery(filters)));
  assert.deepEqual(back, { ...filters, q: "" });
  assert.equal(toQuery(EMPTY_FILTERS), "");
});

test("filters ignore junk in the URL", () => {
  const f = fromQuery(new URLSearchParams("bedrooms=abc&sort=evil&price_max=-4&floors=2"));
  assert.equal(f.bedrooms, null);
  assert.equal(f.sort, "newest");
  assert.equal(f.price_max, null);
  assert.equal(f.floors, 2);
});

test("active filter count ignores search and sort", () => {
  assert.equal(activeCount({ ...EMPTY_FILTERS, q: "bungalow", sort: "views" }), 0);
  assert.equal(activeCount({ ...EMPTY_FILTERS, bedrooms: 2, price_min: 1, price_max: 9, style: ["modern"], verified: true }), 4);
  assert.equal(activeCount({ ...EMPTY_FILTERS, plot_w: 10 }), 0);
  assert.deepEqual(toggle(["a"], "a"), []);
  assert.deepEqual(toggle(["a"], "b"), ["a", "b"]);
});

test("plan search words", () => {
  assert.equal(looksLikePlanSearch("ramani ya nyumba"), true);
  assert.equal(looksLikePlanSearch("Michoro"), true);
  assert.equal(looksLikePlanSearch("BoQ"), true);
  assert.equal(looksLikePlanSearch("simenti"), false);
  assert.equal(looksLikePlanSearch("ra"), false);
});

const ctx = { level: "none" as const, hasCover: true, today: "2026-12-09" };

function complete() {
  const draft = emptyDraft();
  Object.assign(draft, {
    title: "Bungalow ya vyumba 3",
    description: "Bungalow ya kisasa yenye vyumba vitatu na sebule kubwa.",
    style: "bungalow",
    bedrooms: "3",
    bathrooms: "2",
    built_area_m2: "120",
    footprint_w: "12",
    footprint_d: "10",
  });
  draft.included = { floor_plans: true };
  draft.packages = [{ ...draft.packages[0], name: "PDF", price: "350,000" }];
  draft.declarations = { author: true, not_copied: true, no_third_party: true, terms: true, copyright_reg: "" };
  return draft;
}

test("wizard: a complete concept draft passes every step", () => {
  const draft = complete();
  assert.deepEqual(stepErrors("review", draft, ctx), []);
  assert.equal(firstBadStep(draft, ctx), null);
});

test("wizard: readiness follows PLAN_READINESS_RULES", () => {
  const at = (readiness: string, level: "none" | "declared" | "verified") =>
    stepErrors("seller", { ...complete(), readiness: readiness as never }, { ...ctx, level }).includes("readiness_unverified");
  assert.equal(at("concept", "none"), false);
  assert.equal(at("developed_design", "none"), true);
  assert.equal(at("developed_design", "declared"), false);
  assert.equal(at("permit_set_signed", "declared"), true);
  assert.equal(at("construction_set", "declared"), true);
  assert.equal(at("permit_set_signed", "verified"), false);
});

test("wizard: the seller step needs no designer profile and carries the seller identity", () => {
  const draft = { ...complete(), seller: { type: "owner", name: "Familia Ally", phone: "0712345678", whatsapp: "" } };
  assert.deepEqual(stepErrors("seller", draft, ctx), []);
  assert.equal((toPayload(draft) as { seller: { name: string } }).seller.name, "Familia Ally");
  assert.equal(fromPlan({ ...toPayload(draft), attributes: { seller: draft.seller } } as never).seller.type, "owner");
});

test("wizard: signed sets need signers with a valid date", () => {
  const draft = { ...complete(), readiness: "permit_set_signed" as const };
  const errors = stepErrors("packages", draft, { ...ctx, level: "verified" as const });
  assert.ok(errors.includes("signers.architect_aqrb"));
  assert.ok(errors.includes("signers.engineer_erb"));
  draft.signers = { ...draft.signers, architect_name: "A", architect_aqrb: "1", architect_valid_until: "2020-01-01", engineer_name: "B", engineer_erb: "2" };
  assert.deepEqual(stepErrors("packages", draft, { ...ctx, level: "verified" as const }), ["signers.architect_expired"]);
});

test("wizard: details, packages, declarations and cover are checked", () => {
  const draft = emptyDraft();
  const details = stepErrors("details", draft, ctx);
  for (const key of ["title", "description", "style", "bedrooms", "footprint"]) assert.ok(details.includes(key), key);
  assert.ok(stepErrors("packages", draft, ctx).includes("packages.0.name"));
  assert.ok(stepErrors("packages", draft, ctx).includes("included"));
  assert.equal(stepErrors("declarations", draft, ctx).length, 4);
  assert.deepEqual(stepErrors("media", draft, { ...ctx, hasCover: false }), ["cover"]);
  assert.equal(firstBadStep(draft, ctx), "details");
  assert.ok(stepErrors("details", { ...complete(), cost_low: "5" }, ctx).includes("cost"));
});

test("wizard payload uses numbers and drops signers for concept plans", () => {
  const draft = complete();
  draft.signers.architect_name = "Should not be sent";
  const payload = toPayload(draft) as { packages: { price: number }[]; signers: object; bedrooms: number; cost_low: unknown };
  assert.equal(payload.packages[0].price, 350000);
  assert.equal(payload.bedrooms, 3);
  assert.equal(payload.cost_low, null);
  assert.deepEqual(payload.signers, {});
});

test("wizard payload leaves unfinished packages on the device", () => {
  const draft = emptyDraft();
  const payload = toPayload(draft) as { packages: unknown[] };
  assert.deepEqual(payload.packages, []);
});

test("wizard rebuilds a draft from a saved plan", () => {
  const draft = fromPlan({
    title: "T",
    readiness: "construction_set",
    bedrooms: 4,
    attributes: { included: { boq: true }, signers: { architect_name: "A" }, declarations: { author: true }, features: ["Baraza", "Stoo"] },
    packages: [{ id: "p1", name: "PDF", price: 10, license: "study_set" }],
  });
  assert.equal(draft.readiness, "construction_set");
  assert.equal(draft.bedrooms, "4");
  assert.equal(draft.included.boq, true);
  assert.equal(draft.signers.architect_name, "A");
  assert.equal(draft.features, "Baraza, Stoo");
  assert.equal(draft.packages[0].license, "study_set");
  assert.equal(draft.declarations.author, true);
  assert.equal(draft.declarations.terms, false);
});

test("rate limit and quarantine errors read well in both languages", () => {
  assert.equal(friendlyError(429, "Too many attempts. Try again in 7 min", "sw"), "Umejaribu mara nyingi kwa muda mfupi. Jaribu tena baada ya dakika 7.");
  assert.equal(friendlyError(429, "Too many attempts. Try again in 7 min", "en"), "Too many tries in a short time. Please try again in 7 min.");
  assert.match(friendlyError(429, "Download limit reached", "sw"), /kikomo cha kupakua/);
  assert.match(friendlyError(409, "This file is still being checked", "sw"), /^Faili inakaguliwa/);
  assert.match(friendlyError(410, "This file was blocked by the safety scan", "en"), /blocked/);
  assert.equal(friendlyError(400, "Choose a region", "sw"), "Choose a region");
});

test("attachments: images and PDF only, 10 MB, three files", () => {
  assert.equal(attachmentProblem({ name: "kiwanja.JPG", size: 1000 }, 0), "");
  assert.equal(attachmentProblem({ name: "hati.pdf", size: 1000 }, 2), "");
  assert.equal(attachmentProblem({ name: "map.svg", size: 10 }, 0), "type");
  assert.equal(attachmentProblem({ name: "setup.exe", size: 10 }, 0), "type");
  assert.equal(attachmentProblem({ name: "big.png", size: MAX_ATTACHMENT_BYTES + 1 }, 0), "size");
  assert.equal(attachmentProblem({ name: "a.png", size: 1 }, MAX_ATTACHMENTS), "count");
});
