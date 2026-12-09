"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, FileText, ImagePlus, Lock } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import JengoLoader from "@/components/JengoLoader";
import ScreenHeader from "@/components/ScreenHeader";
import SheetSelect from "@/components/SheetSelect";
import LegalNotes from "@/components/plans/LegalNotes";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { createPlanRequest, uploadRequestAttachment } from "@/lib/plans/api";
import { ATTACH_ACCEPT, MAX_ATTACHMENTS, attachmentProblem, isPdfName } from "@/lib/plans/attachments";
import { REGIONS, UI } from "@/lib/plans/copy";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

const T = {
  note: { sw: "Wauzaji wa ramani watakutumia bei na muda", en: "Plan sellers send you a price and a timeline" },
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
  sketch: { sw: "Mchoro au picha za kiwanja (si lazima)", en: "Plot sketch or photos (optional)" },
  private: { sw: "Faili hizi ni binafsi: wewe, muuzaji uliyemchagua au ambaye umekubali bei yake, na wasimamizi tu ndio wanaweza kuzifungua. Wauzaji wengine wanaona maelezo ya ombi tu. Mahali (GPS) kwenye picha huondolewa.", en: "These files are private: only you, the seller you invited or whose quote you accept, and admins can open them. Other sellers see the brief only. Location (GPS) data is removed from photos." },
  attachType: { sw: "Weka picha (JPG, PNG, WEBP) au PDF tu.", en: "Add photos (JPG, PNG, WEBP) or a PDF only." },
  attachSize: { sw: "Faili ni kubwa mno. Kikomo ni MB 10.", en: "The file is too large. The limit is 10 MB." },
  attachCount: { sw: "Unaweza kuweka faili 3 tu.", en: "You can add up to 3 files." },
  attachFailed: { sw: "Ombi limetumwa, lakini faili hizi hazikupakiwa: {names}", en: "The request was sent, but these files were not uploaded: {names}" },
  send: { sw: "Tuma ombi", en: "Send request" },
  sent: { sw: "Ombi limetumwa", en: "Request sent" },
  matched: { sw: "Wauzaji {n} wenye ramani zinazolingana wamejulishwa. Wauzaji wote wenye ramani hewani wanaweza kuliona.", en: "{n} sellers with matching plans were notified. Every seller with a live plan can see it." },
  direct: { sw: "Ombi hili litaenda kwa muuzaji uliyemchagua tu.", en: "Only the seller you chose will see this request." },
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
  const [form, setForm] = useState({ region: "", plot_w: "", plot_d: "", plot_area: "", bedrooms: "3", floors: "1", budget_low: "", budget_high: "", style_notes: "", timeline: "" });
  // Files stay on the device until the request exists, then go straight to private storage.
  const [picked, setPicked] = useState<{ file: File; preview: string }[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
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
        designer_id: designer,
      });
      const missed: string[] = [];
      for (const item of picked) {
        try {
          await uploadRequestAttachment(res.id, item.file);
        } catch (err) {
          missed.push(`${item.file.name}${err instanceof Error && err.message ? ` (${err.message})` : ""}`);
        }
      }
      setFailed(missed);
      setMatched(res.matched ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const pick = (list: FileList | null) => {
    setError("");
    let count = picked.length;
    const next: { file: File; preview: string }[] = [];
    for (const file of Array.from(list || [])) {
      const problem = attachmentProblem(file, count);
      if (problem) {
        setError(c(problem === "type" ? T.attachType : problem === "size" ? T.attachSize : T.attachCount));
        break;
      }
      next.push({ file, preview: isPdfName(file.name) ? "" : URL.createObjectURL(file) });
      count += 1;
    }
    if (next.length) setPicked((cur) => [...cur, ...next]);
    if (sketchInput.current) sketchInput.current.value = "";
  };

  const drop = (index: number) => {
    setPicked((cur) => {
      const gone = cur[index];
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return cur.filter((_, i) => i !== index);
    });
  };

  const latest = useRef(picked);
  useEffect(() => {
    latest.current = picked;
  }, [picked]);
  useEffect(() => () => latest.current.forEach((item) => item.preview && URL.revokeObjectURL(item.preview)), []);

  if (matched !== null) {
    return (
      <AuthGate>
        <main className="wizard-page">
          <div className="wizard-success">
            <span className="wizard-check"><Check size={32} /></span>
            <h1 className="font-heading text-4xl">{c(T.sent)}</h1>
            <p style={{ color: "var(--muted)" }}>{designer ? c(T.direct) : c(T.matched, { n: matched })}</p>
            {failed.length ? <p className="wizard-error">{c(T.attachFailed, { names: failed.join(", ") })}</p> : null}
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
        <ScreenHeader compact title={c(UI.request)} note={c(T.note)} backLabel="Back" onBack={() => goBack(router)} />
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
              {picked.map((item, index) => (
                <div key={`${item.file.name}-${index}`} className="shot">
                  {item.preview ? (
                    <img src={item.preview} alt="" />
                  ) : (
                    <span className="plan-attach-doc"><FileText size={20} aria-hidden /><span>{item.file.name}</span></span>
                  )}
                  <button type="button" className="shot-x" aria-label={c({ sw: "Ondoa", en: "Remove" })} onClick={() => drop(index)}><span>×</span></button>
                </div>
              ))}
              {picked.length < MAX_ATTACHMENTS ? (
                <button type="button" className="shot" aria-label={c(T.sketch)} onClick={() => sketchInput.current?.click()}>
                  <ImagePlus size={20} aria-hidden />
                </button>
              ) : null}
            </div>
            <p className="plan-fine plan-inline"><span><Lock size={12} aria-hidden />{c(T.private)}</span></p>
            <input ref={sketchInput} type="file" multiple accept={ATTACH_ACCEPT} className="hidden" onChange={(e) => pick(e.target.files)} />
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
