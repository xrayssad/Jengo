"use client";

import { useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import { EMPTY_FILTERS, toggle, type PlanFilters } from "@/lib/plans/filters";
import { LICENSES, READINESS, REGIONS, STYLES, UI } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

const TEXT = {
  bedrooms: { sw: "Vyumba vya kulala", en: "Bedrooms" },
  floors: { sw: "Ghorofa", en: "Floors" },
  area: { sw: "Ukubwa wa nyumba (m²)", en: "House size (m²)" },
  plot: { sw: "Inafaa kiwanja changu (m)", en: "Fits my plot (m)" },
  price: { sw: "Bei ya ramani (TSh)", en: "Plan price (TSh)" },
  cost: { sw: "Gharama ya kujenga (TSh)", en: "Build cost (TSh)" },
  style: { sw: "Mtindo", en: "Style" },
  readiness: { sw: "Hatua ya ramani", en: "Readiness" },
  license: { sw: "Leseni", en: "Licence" },
  region: { sw: "Mkoa anaohudumia", en: "Region served" },
  any: { sw: "Yoyote", en: "Any" },
  min: { sw: "Chini", en: "Min" },
  max: { sw: "Juu", en: "Max" },
  width: { sw: "Upana", en: "Width" },
  depth: { sw: "Urefu", en: "Depth" },
  boq: { sw: "Ina BoQ", en: "Includes BoQ" },
  verified: { sw: "Mbunifu amehakikiwa", en: "Verified designer" },
};

function numberOrNull(value: string): number | null {
  const raw = value.replace(/[^0-9.]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export default function PlanFiltersSheet({
  open,
  value,
  onClose,
  onApply,
}: {
  open: boolean;
  value: PlanFilters;
  onClose: () => void;
  onApply: (next: PlanFilters) => void;
}) {
  const { c } = usePlansCopy();
  // The parent mounts this sheet only while it is open, so the draft starts from the applied filters each time.
  const [draft, setDraft] = useState<PlanFilters>(value);
  const set = <K extends keyof PlanFilters>(key: K, next: PlanFilters[K]) => setDraft((cur) => ({ ...cur, [key]: next }));

  const counter = (key: "bedrooms" | "floors", options: number[]) => (
    <div className="plan-filter">
      <p className="wizard-label">{c(TEXT[key])}</p>
      <div className="wizard-chips">
        <button type="button" className={draft[key] === null ? "filter-chip is-on" : "filter-chip"} aria-pressed={draft[key] === null} onClick={() => set(key, null)}>
          {c(TEXT.any)}
        </button>
        {options.map((n) => (
          <button key={n} type="button" className={draft[key] === n ? "filter-chip is-on" : "filter-chip"} aria-pressed={draft[key] === n} onClick={() => set(key, n)}>
            {n === options[options.length - 1] ? `${n}+` : n}
          </button>
        ))}
      </div>
    </div>
  );

  const range = (label: { sw: string; en: string }, low: keyof PlanFilters, high: keyof PlanFilters, names = [TEXT.min, TEXT.max]) => (
    <div className="plan-filter">
      <p className="wizard-label">{c(label)}</p>
      <div className="fit-grid">
        {[low, high].map((key, index) => (
          <label key={key} className="fit-field">
            <span>{c(names[index])}</span>
            <input
              className="wizard-input"
              inputMode="numeric"
              value={draft[key] === null ? "" : String(draft[key])}
              onChange={(e) => set(key, numberOrNull(e.target.value) as never)}
            />
          </label>
        ))}
      </div>
    </div>
  );

  const chips = (label: { sw: string; en: string }, key: "style" | "readiness" | "license", options: Record<string, { sw: string; en: string }>) => (
    <div className="plan-filter">
      <p className="wizard-label">{c(label)}</p>
      <div className="wizard-chips">
        {Object.entries(options).map(([id, text]) => {
          const on = draft[key].includes(id);
          return (
            <button key={id} type="button" className={on ? "filter-chip is-on" : "filter-chip"} aria-pressed={on} onClick={() => set(key, toggle(draft[key], id))}>
              {c(text)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const toggleRow = (label: { sw: string; en: string }, key: "boq" | "verified") => (
    <div className="wizard-toggle">
      <span>{c(label)}</span>
      <button type="button" className={draft[key] ? "wizard-switch is-on" : "wizard-switch"} aria-pressed={draft[key]} aria-label={c(label)} onClick={() => set(key, !draft[key])}>
        <i />
      </button>
    </div>
  );

  return (
    <BottomSheet open={open} title={c(UI.filters)} onClose={onClose} expandable>
      <div className="plan-filters">
        {counter("bedrooms", [1, 2, 3, 4, 5])}
        {counter("floors", [1, 2, 3])}
        {range(TEXT.plot, "plot_w", "plot_d", [TEXT.width, TEXT.depth])}
        {range(TEXT.area, "area_min", "area_max")}
        {range(TEXT.price, "price_min", "price_max")}
        {range(TEXT.cost, "cost_min", "cost_max")}
        {chips(TEXT.style, "style", STYLES)}
        {chips(TEXT.readiness, "readiness", Object.fromEntries(Object.entries(READINESS).map(([k, v]) => [k, v.label])))}
        {chips(TEXT.license, "license", Object.fromEntries(Object.entries(LICENSES).map(([k, v]) => [k, v.label])))}
        {toggleRow(TEXT.boq, "boq")}
        {toggleRow(TEXT.verified, "verified")}
        <div className="plan-filter">
          <p className="wizard-label">{c(TEXT.region)}</p>
          <div className="wizard-chips plan-chip-scroll">
            {["", ...REGIONS].map((name) => (
              <button key={name || "any"} type="button" className={draft.region === name ? "filter-chip is-on" : "filter-chip"} aria-pressed={draft.region === name} onClick={() => set("region", name)}>
                {name || c(TEXT.any)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="plan-filter-actions">
        <button type="button" className="btn-secondary" onClick={() => setDraft({ ...EMPTY_FILTERS, q: draft.q, sort: draft.sort })}>
          {c(UI.clear)}
        </button>
        <button type="button" className="btn-primary" onClick={() => onApply(draft)}>
          {c(UI.show)}
        </button>
      </div>
    </BottomSheet>
  );
}
