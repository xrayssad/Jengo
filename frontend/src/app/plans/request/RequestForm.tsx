"use client";

import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ImagePlus } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import JengoLoader from "@/components/JengoLoader";
import ScreenHeader from "@/components/ScreenHeader";
import SheetSelect from "@/components/SheetSelect";
import LegalNotes from "@/components/plans/LegalNotes";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { createPlanRequest, uploadDesignerImage } from "@/lib/plans/api";
import { REGIONS, UI } from "@/lib/plans/copy";
import "@/components/plans/plans.css";

const T = {
  note: { sw: "Wabunifu watakutumia bei na muda", en: "Designers send you a price and a timeline" },
  region: { sw: "Mkoa", en: "Region" },
  choose: { sw: "Chagua mkoa", en: "Choose a region" },
  plot: { sw: "Kiwanja: upana × urefu (m)", en: "Plot: width × depth (m)" },
  area: { sw: "Au eneo lote (m²)", en: "Or total area (m²)" },
  bedrooms: { sw: "Vyumba vya kulala", en: "Bedrooms" },
  floors: { sw: "Ghorofa", en: "Floors" },
  budget: { sw: "Bajeti ya ramani (TSh)", en: "Budget for the plan (TSh)" },
  low: { sw: "Chini", en: "Low" },
  high: { sw: "Juu", en: "High" },
  style: { sw: "Mtindo na mahitaji", en: "Style and needs" },
  timeline: { sw: "Unahitaji lini?", en: "When do you need it?" },
  sketch: { sw: "Mchoro wa kiwanja (si lazima)", en: "Plot sketch (optional)" },
  send: { sw: "Tuma ombi", en: "Send request" },
  sent: { sw: "Ombi limetumwa", en: "Request sent" },
  matched: { sw: "Wabunifu {n} wanaolingana wamejulishwa.", en: "{n} matching designers can see it." },
  direct: { sw: "Ombi hili litaenda kwa mbunifu uliyemchagua tu.", en: "Only the designer you chose will see this request." },
  see: { sw: "Angalia maombi yangu", en: "See my requests" },
  plotError: { sw: "Weka vipimo vya kiwanja au eneo lote.", en: "Enter the plot size or total area." },
  regionError: { sw: "Chagua mkoa.", en: "Choose a region." },
  bedError: { sw: "Weka idadi ya vyumba.", en: "Enter the number of bedrooms." },
};

const num = (value: string) => {
  const raw = value.replace(/[^0-9.]/g, "");
  return raw ? Number(raw) : null;
};

export default function RequestForm() {
  const router = useRouter();
  const params = useSearchParams();
  const designer = params?.get("designer") || "";
  const { c } = usePlansCopy();
  const [form, setForm] = useState({ region: "", plot_w: "", plot_d: "", plot_area: "", bedrooms: "3", floors: "1", budget_low: "", budget_high: "", style_notes: "", timeline: "", sketch_url: "" });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [matched, setMatched] = useState<number | null>(null);
  const sketchInput = useRef<HTMLInputElement>(null);
  const set = (key: keyof typeof form, value: string) => setForm((cur) => ({ ...cur, [key]: value }));
  const problems = [
    !form.region ? "region" : "",
    !((num(form.plot_w) && num(form.plot_d)) || num(form.plot_area)) ? "plot" : "",
    num(form.bedrooms) === null ? "bedrooms" : "",
  ].filter(Boolean);

  const submit = async () => {
    setTried(true);
    if (problems.length) return;
    setBusy(true);
    setError("");
    try {
      const res = await createPlanRequest({
        region: form.region,
        plot_w: num(form.plot_w),
        plot_d: num(form.plot_d),
        plot_area: num(form.plot_area),
        bedrooms: num(form.bedrooms),
        floors: num(form.floors) || 1,
        budget_low: num(form.budget_low),
        budget_high: num(form.budget_high),
        style_notes: form.style_notes.trim(),
        timeline: form.timeline.trim(),
        sketch_url: form.sketch_url,
        designer_id: designer,
      });
      setMatched(res.matched ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const sketch = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadDesignerImage(file);
      set("sketch_url", res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  if (matched !== null) {
    return (
      <AuthGate>
        <main className="wizard-page">
          <div className="wizard-success">
            <span className="wizard-check"><Check size={32} /></span>
            <h1 className="font-heading text-4xl">{c(T.sent)}</h1>
            <p style={{ color: "var(--muted)" }}>{designer ? c(T.direct) : c(T.matched, { n: matched })}</p>
            <button type="button" className="btn-primary" onClick={() => router.push("/plans/requests")}>{c(T.see)}</button>
          </div>
        </main>
      </AuthGate>
    );
  }

  const field = (label: { sw: string; en: string }, key: keyof typeof form, numeric = true) => (
    <label className="wizard-field">
      <span className="wizard-label">{c(label)}</span>
      <input className="wizard-input" inputMode={numeric ? "decimal" : "text"} value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <AuthGate>
      <main className="wizard-page">
        <ScreenHeader compact title={c(UI.request)} note={c(T.note)} backLabel="Back" onBack={() => router.back()} />
        <div className="wizard-body canvas-read">
          {designer ? <p className="wizard-tip">{c(T.direct)}</p> : null}
          <div className="wizard-field">
            <span className="wizard-label">{c(T.region)}</span>
            <SheetSelect value={form.region} title={c(T.region)} options={[{ value: "", label: c(T.choose) }, ...REGIONS.map((name) => ({ value: name, label: name }))]} onChange={(value) => set("region", value)} />
            {tried && problems.includes("region") ? <span className="wizard-error">{c(T.regionError)}</span> : null}
          </div>
          <div className="wizard-field">
            <span className="wizard-label">{c(T.plot)}</span>
            <div className="fit-grid">
              <input className="wizard-input" inputMode="decimal" aria-label={c(UI.plotWidth)} placeholder={c(UI.plotWidth)} value={form.plot_w} onChange={(e) => set("plot_w", e.target.value)} />
              <input className="wizard-input" inputMode="decimal" aria-label={c(UI.plotDepth)} placeholder={c(UI.plotDepth)} value={form.plot_d} onChange={(e) => set("plot_d", e.target.value)} />
            </div>
          </div>
          {field(T.area, "plot_area")}
          {tried && problems.includes("plot") ? <span className="wizard-error">{c(T.plotError)}</span> : null}
          <div className="wizard-row">
            {field(T.bedrooms, "bedrooms")}
            {field(T.floors, "floors")}
          </div>
          {tried && problems.includes("bedrooms") ? <span className="wizard-error">{c(T.bedError)}</span> : null}
          <div className="wizard-field">
            <span className="wizard-label">{c(T.budget)}</span>
            <div className="fit-grid">
              <input className="wizard-input" inputMode="numeric" placeholder={c(T.low)} aria-label={c(T.low)} value={form.budget_low} onChange={(e) => set("budget_low", e.target.value)} />
              <input className="wizard-input" inputMode="numeric" placeholder={c(T.high)} aria-label={c(T.high)} value={form.budget_high} onChange={(e) => set("budget_high", e.target.value)} />
            </div>
          </div>
          <label className="wizard-field">
            <span className="wizard-label">{c(T.style)}</span>
            <textarea className="wizard-input" rows={3} maxLength={1000} value={form.style_notes} onChange={(e) => set("style_notes", e.target.value)} />
          </label>
          {field(T.timeline, "timeline", false)}
          <div className="wizard-field">
            <span className="wizard-label">{c(T.sketch)}</span>
            <div className="shot-grid">
              {form.sketch_url ? (
                <div className="shot">
                  <img src={form.sketch_url} alt="" />
                  <button type="button" className="shot-x" aria-label={c({ sw: "Ondoa", en: "Remove" })} onClick={() => set("sketch_url", "")}><span>×</span></button>
                </div>
              ) : (
                <button type="button" className="shot" onClick={() => sketchInput.current?.click()}>
                  <ImagePlus size={20} aria-hidden />
                </button>
              )}
            </div>
            <input ref={sketchInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => sketch(e.target.files?.[0])} />
          </div>
          {error ? <p className="wizard-error">{error}</p> : null}
          <LegalNotes />
        </div>
        <div className="wizard-actions keyboard-dock" style={{ bottom: "var(--keyboard-inset, 0px)" }}>
          <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={busy} onClick={submit}>
            {busy ? <JengoLoader size={18} /> : null}
            {c(T.send)}
          </button>
        </div>
      </main>
    </AuthGate>
  );
}
