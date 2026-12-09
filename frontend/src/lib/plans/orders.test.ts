import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_COMPARE, chatText, materialsNote, orderTone, parseOrderLine, parsePrice, readCompare, toggleCompare, whatsappShare, writeCompare } from "./orders";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe("orders", () => {
  it("parses chat order lines", () => {
    assert.deepEqual(parseOrderLine("[[order]] JO-ABCD2345 accepted"), { code: "JO-ABCD2345", event: "accepted" });
    assert.equal(parseOrderLine("habari"), null);
    assert.equal(parseOrderLine("[[order]]"), null);
    assert.equal(chatText("[[order]] JO-1 granted", "en"), "Files for order JO-1 released, licence issued");
    assert.equal(chatText("[[order]] JO-1 nonsense", "sw"), "JO-1");
    assert.equal(chatText("Habari", "sw"), "Habari");
  });

  it("tones", () => {
    assert.equal(orderTone("granted"), "ok");
    assert.equal(orderTone("awaiting_payment"), "wait");
    assert.equal(orderTone("disputed"), "bad");
    assert.equal(orderTone("cancelled"), "muted");
  });

  it("parses prices", () => {
    assert.equal(parsePrice(""), "");
    assert.equal(parsePrice("350,000"), 350000);
    assert.equal(parsePrice("0"), 0);
    assert.equal(parsePrice("-1"), null);
    assert.equal(parsePrice("12.5"), null);
  });
});

describe("compare", () => {
  it("caps at three and keeps users apart", () => {
    let ids: string[] = [];
    for (const id of ["a", "b", "c"]) ids = toggleCompare(ids, id) ?? ids;
    assert.equal(ids.length, MAX_COMPARE);
    assert.equal(toggleCompare(ids, "d"), null);
    assert.deepEqual(toggleCompare(ids, "b"), ["a", "c"]);
    const store = memory();
    writeCompare("u1", ids, store);
    assert.deepEqual(readCompare("u1", store), ["a", "b", "c"]);
    assert.deepEqual(readCompare("u2", store), []);
    store.setItem("jengo_plan_compare:u3", "not json");
    assert.deepEqual(readCompare("u3", store), []);
  });
});

describe("share and materials", () => {
  it("builds links and notes", () => {
    assert.equal(whatsappShare("Ramani", "https://x/plans/1"), "https://wa.me/?text=Ramani%0Ahttps%3A%2F%2Fx%2Fplans%2F1");
    const note = materialsNote({ code: "RM-1", title: "Bungalow", bedrooms: 3, floors: 1, built_area_m2: 120, attributes: {} }, "sw");
    assert.ok(note.includes("RM-1"));
    assert.ok(note.includes("vyumba 3"));
  });
});
