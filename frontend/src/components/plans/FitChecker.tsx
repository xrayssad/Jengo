"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, CircleX } from "lucide-react";
import { DEFAULT_SETBACKS, plotFit, type FitResult } from "@/lib/plans/fit";
import { TYPICAL_SETBACKS, UI } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

type PlanSize = { footprint_w?: number | null; footprint_d?: number | null; min_plot_w?: number | null; min_plot_d?: number | null };

/** "Inafaa kiwanja changu?" Answers on the device as the person types; nothing is sent or saved. */
export default function FitChecker({ plan }: { plan: PlanSize }) {
  const { c } = usePlansCopy();
  const [w, setW] = useState("");
  const [d, setD] = useState("");
  const [front, setFront] = useState(String(DEFAULT_SETBACKS.front));
  const [rear, setRear] = useState(String(DEFAULT_SETBACKS.rear));
  const [side, setSide] = useState(String(DEFAULT_SETBACKS.side));
  const result = useMemo(
    () => plotFit(w, d, plan, { front: Number(front), rear: Number(rear), side: Number(side) }),
    [w, d, front, rear, side, plan],
  );
  const asked = Boolean(w && d);
  const field = (label: string, value: string, set: (v: string) => void, id: string) => (
    <label className="fit-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} className="wizard-input" inputMode="decimal" value={value} onChange={(e) => set(e.target.value.replace(/[^0-9.,]/g, ""))} />
    </label>
  );
  return (
    <section className="plan-section" aria-labelledby="fit-title">
      <h2 id="fit-title" className="plan-h2">{c(UI.fitTitle)}</h2>
      <div className="fit-grid">
        {field(c(UI.plotWidth), w, setW, "fit-w")}
        {field(c(UI.plotDepth), d, setD, "fit-d")}
      </div>
      <details className="fit-more">
        <summary>{c(UI.setbacks)}</summary>
        <div className="fit-grid is-three">
          {field(c(UI.front), front, setFront, "fit-front")}
          {field(c(UI.rear), rear, setRear, "fit-rear")}
          {field(c(UI.side), side, setSide, "fit-side")}
        </div>
        <p className="plan-fine">{c(TYPICAL_SETBACKS)}</p>
      </details>
      {asked ? <FitAnswer result={result} /> : <p className="plan-fine">{c(TYPICAL_SETBACKS)}</p>}
    </section>
  );
}

export function FitAnswer({ result }: { result: FitResult }) {
  const { c } = usePlansCopy();
  const tone = result.verdict;
  const Icon = tone === "fits" ? CheckCircle2 : tone === "tight" ? CircleAlert : CircleX;
  const label = tone === "fits" ? UI.fits : tone === "tight" ? UI.tight : tone === "no" ? UI.no : UI.unknown;
  return (
    <div className={`fit-answer is-${tone}`} role="status" aria-live="polite">
      <p className="fit-verdict">
        <Icon size={18} aria-hidden />
        <strong>{c(label)}</strong>
        {result.margin != null && tone !== "unknown" ? (
          <span>{result.margin < 0 ? c(UI.short, { n: Math.abs(result.margin) }) : c(UI.margin, { n: result.margin })}</span>
        ) : null}
      </p>
      {result.rotated && result.verdict !== "no" ? <p className="plan-fine">{c(UI.rotated)}</p> : null}
      {result.plot && result.buildable ? <FitDiagram result={result} /> : null}
    </div>
  );
}

/** Plot, buildable box and house footprint drawn to scale. */
function FitDiagram({ result }: { result: FitResult }) {
  const { c } = usePlansCopy();
  const plot = result.plot!;
  const sb = result.setbacks!;
  const size = 180;
  const scale = size / Math.max(plot.w, plot.d);
  const pw = plot.w * scale;
  const pd = plot.d * scale;
  const bx = sb.side * scale;
  const by = sb.rear * scale;
  const bw = Math.max(0, result.buildable!.w * scale);
  const bd = Math.max(0, result.buildable!.d * scale);
  const fp = result.footprint;
  const fw = fp ? fp.w * scale : 0;
  const fd = fp ? fp.d * scale : 0;
  const fx = bx + (bw - fw) / 2;
  const fy = by + (bd - fd) / 2;
  return (
    <figure className="fit-diagram">
      <svg viewBox={`-6 -6 ${pw + 12} ${pd + 28}`} width={pw + 12} height={pd + 34} style={{ maxWidth: "100%", height: "auto" }} role="img" aria-label={`${plot.w} × ${plot.d} m`}>
        <rect x={0} y={0} width={pw} height={pd} className="fit-plot" rx={3} />
        {bw > 0 && bd > 0 ? <rect x={bx} y={by} width={bw} height={bd} className="fit-build" rx={2} /> : null}
        {fp ? <rect x={fx} y={fy} width={fw} height={fd} className={`fit-house is-${result.verdict}`} rx={2} /> : null}
        <text x={pw / 2} y={pd + 18} textAnchor="middle" className="fit-label">{`${plot.w} m × ${plot.d} m`}</text>
      </svg>
      <figcaption className="fit-legend">
        <span><i className="fit-key is-build" />{c(UI.buildable)}</span>
        {fp ? <span><i className={`fit-key is-house is-${result.verdict}`} />{c(UI.footprint)}</span> : null}
      </figcaption>
    </figure>
  );
}
