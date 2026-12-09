/** Plot fit checker. Mirrors backend/app/plans/rules.py plot_fit so the page can answer instantly. */

export type Setbacks = { front: number; rear: number; side: number };
export type FitVerdict = "fits" | "tight" | "no" | "unknown";
export type FitResult = {
  verdict: FitVerdict;
  plot?: { w: number; d: number };
  buildable?: { w: number; d: number };
  footprint?: { w: number; d: number };
  setbacks?: Setbacks;
  margin?: number;
  rotated?: boolean;
  basis?: "footprint" | "min_plot";
};

export const DEFAULT_SETBACKS: Setbacks = { front: 3, rear: 1.5, side: 1.5 };
export const TIGHT_MARGIN_M = 0.5;

function num(value: unknown, low = 1, high = 10000): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < low || n > high) return null;
  return Math.round(n * 100) / 100;
}

const round = (n: number) => Math.round(n * 100) / 100;

function verdictFor(margin: number): FitVerdict {
  if (margin >= TIGHT_MARGIN_M) return "fits";
  if (margin >= 0) return "tight";
  return "no";
}

export function plotFit(
  plotW: unknown,
  plotD: unknown,
  plan: { footprint_w?: number | null; footprint_d?: number | null; min_plot_w?: number | null; min_plot_d?: number | null },
  setbacks: Partial<Setbacks> = {},
): FitResult {
  const pw = num(plotW);
  const pd = num(plotD);
  if (!pw || !pd) return { verdict: "unknown" };
  const sb: Setbacks = { ...DEFAULT_SETBACKS };
  for (const key of ["front", "rear", "side"] as const) {
    const value = num(setbacks[key], 0, 100);
    if (value !== null) sb[key] = value;
  }
  const buildW = pw - 2 * sb.side;
  const buildD = pd - sb.front - sb.rear;
  const base = { plot: { w: pw, d: pd }, setbacks: sb, buildable: { w: round(Math.max(buildW, 0)), d: round(Math.max(buildD, 0)) } };
  const fw = num(plan.footprint_w);
  const fd = num(plan.footprint_d);
  if (!fw || !fd) {
    const mw = num(plan.min_plot_w);
    const md = num(plan.min_plot_d);
    if (!mw || !md) return { ...base, verdict: "unknown" };
    const straight = Math.min(pw - mw, pd - md);
    const turned = Math.min(pw - md, pd - mw);
    const margin = Math.max(straight, turned);
    return { ...base, verdict: verdictFor(margin), basis: "min_plot", margin: round(margin), rotated: turned > straight };
  }
  if (buildW <= 0 || buildD <= 0) return { ...base, verdict: "no", basis: "footprint", margin: round(Math.min(buildW, buildD)), rotated: false };
  const straight = Math.min(buildW - fw, buildD - fd);
  const turned = Math.min(buildW - fd, buildD - fw);
  const rotated = turned > straight;
  const margin = rotated ? turned : straight;
  return {
    ...base,
    verdict: verdictFor(margin),
    basis: "footprint",
    margin: round(margin),
    rotated,
    footprint: rotated ? { w: fd, d: fw } : { w: fw, d: fd },
  };
}
