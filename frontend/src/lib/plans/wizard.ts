/** Seller wizard state and validation. Mirrors the server's publish rules so errors show before sending. */

export type Package = {
  id?: string;
  name: string;
  price: string;
  license: "" | "single_build" | "unlimited_build" | "study_set";
  formats: string[];
  modifications: boolean;
  revisions: string;
  delivery_days: string;
};

export type Service = { offered: boolean; price_from: string; quote: boolean };

export type PlanDraft = {
  title: string;
  description: string;
  style: string;
  readiness: "concept" | "developed_design" | "permit_set_signed" | "construction_set";
  floors: string;
  bedrooms: string;
  bathrooms: string;
  toilets: string;
  staff_quarters: boolean;
  built_area_m2: string;
  footprint_w: string;
  footprint_d: string;
  min_plot_w: string;
  min_plot_d: string;
  roof_type: string;
  foundation_type: string;
  structure_type: string;
  ceiling_height: string;
  features: string;
  cost_low: string;
  cost_high: string;
  finish_level: string;
  cost_assumptions: string;
  included: Record<string, boolean>;
  formats: string[];
  sheet_size: string;
  scale: string;
  signers: {
    architect_name: string;
    architect_aqrb: string;
    architect_valid_until: string;
    engineer_name: string;
    engineer_erb: string;
    surveyor_name: string;
    surveyor_reg: string;
  };
  packages: Package[];
  /** Who sells this plan. Defaults from the account; a designer profile is optional. */
  seller: { type: string; name: string; phone: string; whatsapp: string };
  services: { adaptation: Service; modification: Service };
  declarations: { author: boolean; not_copied: boolean; no_third_party: boolean; terms: boolean; copyright_reg: string };
};

export const WIZARD_STEPS = ["seller", "details", "media", "packages", "declarations", "review"] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export const SIGNED = new Set(["permit_set_signed", "construction_set"]);

export type RegistrationLevel = "none" | "declared" | "verified";
const LEVELS: RegistrationLevel[] = ["none", "declared", "verified"];

/** Mirrors PLAN_READINESS_RULES in backend/app/plans/config.py. Conservative pending legal review. */
export const PLAN_READINESS_RULES: Record<PlanDraft["readiness"], RegistrationLevel> = {
  concept: "none",
  developed_design: "declared",
  permit_set_signed: "verified",
  construction_set: "verified",
};

export function readinessAllowed(readiness: PlanDraft["readiness"], level: RegistrationLevel) {
  return LEVELS.indexOf(level) >= LEVELS.indexOf(PLAN_READINESS_RULES[readiness] || "verified");
}

export type WizardCtx = { level: RegistrationLevel; hasCover: boolean; today?: string };

export function emptyPackage(): Package {
  return { name: "", price: "", license: "single_build", formats: ["pdf"], modifications: false, revisions: "1", delivery_days: "2" };
}

export function emptyDraft(): PlanDraft {
  return {
    title: "",
    description: "",
    style: "",
    readiness: "concept",
    floors: "1",
    bedrooms: "",
    bathrooms: "",
    toilets: "",
    staff_quarters: false,
    built_area_m2: "",
    footprint_w: "",
    footprint_d: "",
    min_plot_w: "",
    min_plot_d: "",
    roof_type: "",
    foundation_type: "",
    structure_type: "",
    ceiling_height: "",
    features: "",
    cost_low: "",
    cost_high: "",
    finish_level: "",
    cost_assumptions: "",
    included: {},
    formats: ["pdf"],
    sheet_size: "",
    scale: "",
    signers: { architect_name: "", architect_aqrb: "", architect_valid_until: "", engineer_name: "", engineer_erb: "", surveyor_name: "", surveyor_reg: "" },
    packages: [emptyPackage()],
    services: { adaptation: { offered: false, price_from: "", quote: false }, modification: { offered: false, price_from: "", quote: false } },
    declarations: { author: false, not_copied: false, no_third_party: false, terms: false, copyright_reg: "" },
    seller: { type: "", name: "", phone: "", whatsapp: "" },
  };
}

function n(value: string): number | null {
  const raw = String(value ?? "").replace(/[, ]/g, "");
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Field errors for one step. Keys match the server's problem names where they overlap. */
export function stepErrors(step: WizardStep, draft: PlanDraft, ctx: WizardCtx): string[] {
  const out: string[] = [];
  const today = ctx.today || new Date().toISOString().slice(0, 10);
  if (step === "seller") {
    if (!readinessAllowed(draft.readiness, ctx.level)) out.push("readiness_unverified");
  }
  if (step === "details") {
    if (draft.title.trim().length < 5) out.push("title");
    if (draft.description.trim().length < 20) out.push("description");
    if (!draft.style) out.push("style");
    for (const key of ["floors", "bedrooms", "bathrooms", "built_area_m2"] as const) {
      if (n(draft[key]) === null) out.push(key);
    }
    const area = n(draft.built_area_m2);
    if (area !== null && (area < 10 || area > 20000)) out.push("built_area_m2");
    const hasFootprint = n(draft.footprint_w) && n(draft.footprint_d);
    const hasPlot = n(draft.min_plot_w) && n(draft.min_plot_d);
    if (!hasFootprint && !hasPlot) out.push("footprint");
    const low = n(draft.cost_low);
    const high = n(draft.cost_high);
    if ((low === null) !== (high === null)) out.push("cost");
    if (low !== null && high !== null && high < low) out.push("cost");
  }
  if (step === "media") {
    if (!ctx.hasCover) out.push("cover");
  }
  if (step === "packages") {
    if (!Object.values(draft.included).some(Boolean)) out.push("included");
    if (!draft.packages.length) out.push("packages");
    draft.packages.forEach((pkg, index) => {
      if (!pkg.name.trim()) out.push(`packages.${index}.name`);
      const price = n(pkg.price);
      if (price === null || price < 0) out.push(`packages.${index}.price`);
      if (!pkg.license) out.push(`packages.${index}.license`);
    });
    if (SIGNED.has(draft.readiness)) {
      const s = draft.signers;
      if (!s.architect_name.trim()) out.push("signers.architect_name");
      if (!s.architect_aqrb.trim()) out.push("signers.architect_aqrb");
      if (!s.architect_valid_until) out.push("signers.architect_valid_until");
      else if (s.architect_valid_until < today) out.push("signers.architect_expired");
      if (!s.engineer_name.trim()) out.push("signers.engineer_name");
      if (!s.engineer_erb.trim()) out.push("signers.engineer_erb");
    }
  }
  if (step === "declarations") {
    for (const key of ["author", "not_copied", "no_third_party", "terms"] as const) {
      if (!draft.declarations[key]) out.push(`declarations.${key}`);
    }
  }
  if (step === "review") {
    for (const other of WIZARD_STEPS) {
      if (other !== "review") out.push(...stepErrors(other, draft, ctx));
    }
  }
  return Array.from(new Set(out));
}

/** The JSON the API expects. Empty strings become null so the server can tell "not given" from zero. */
export function toPayload(draft: PlanDraft): Record<string, unknown> {
  const service = (s: Service) => (s.offered ? { offered: true, quote: s.quote, price_from: n(s.price_from) } : null);
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    style: draft.style,
    readiness: draft.readiness,
    floors: n(draft.floors),
    bedrooms: n(draft.bedrooms),
    bathrooms: n(draft.bathrooms),
    toilets: n(draft.toilets),
    staff_quarters: draft.staff_quarters,
    built_area_m2: n(draft.built_area_m2),
    footprint_w: n(draft.footprint_w),
    footprint_d: n(draft.footprint_d),
    min_plot_w: n(draft.min_plot_w),
    min_plot_d: n(draft.min_plot_d),
    roof_type: draft.roof_type,
    foundation_type: draft.foundation_type,
    structure_type: draft.structure_type,
    ceiling_height: n(draft.ceiling_height),
    features: draft.features.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 20),
    cost_low: n(draft.cost_low),
    cost_high: n(draft.cost_high),
    finish_level: draft.finish_level,
    cost_assumptions: draft.cost_assumptions.trim(),
    included: draft.included,
    formats: draft.formats,
    sheet_size: draft.sheet_size,
    scale: draft.scale.trim(),
    metric: true,
    signers: SIGNED.has(draft.readiness) ? draft.signers : {},
    seller: draft.seller,
    // Drafts are saved between steps; a package the seller has not finished stays on the device until it is complete.
    packages: draft.packages.filter((pkg) => pkg.name.trim() && (n(pkg.price) ?? 0) > 0 && pkg.license).map((pkg) => ({
      name: pkg.name.trim(),
      price: n(pkg.price),
      license: pkg.license,
      formats: pkg.formats,
      modifications: pkg.modifications,
      revisions: n(pkg.revisions) ?? 0,
      delivery_days: n(pkg.delivery_days) ?? 0,
    })),
    services: { adaptation: service(draft.services.adaptation), modification: service(draft.services.modification) },
    declarations: draft.declarations,
  };
}

type ServerPlan = {
  title?: string;
  description?: string;
  style?: string;
  readiness?: string;
  floors?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  toilets?: number | null;
  built_area_m2?: number | null;
  footprint_w?: number | null;
  footprint_d?: number | null;
  min_plot_w?: number | null;
  min_plot_d?: number | null;
  ceiling_height?: number | null;
  cost_low?: number | null;
  cost_high?: number | null;
  attributes?: Record<string, unknown> | null;
  packages?: { id?: string; name?: string; price?: number; license?: string; formats?: string[]; modifications?: boolean; revisions?: number; delivery_days?: number }[];
};

const s = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Rebuild a draft from a saved plan so a seller can keep editing. */
export function fromPlan(plan: ServerPlan): PlanDraft {
  const base = emptyDraft();
  const attrs = (plan.attributes || {}) as Record<string, unknown>;
  const signers = (attrs.signers || {}) as Record<string, string>;
  const declarations = (attrs.declarations || {}) as Record<string, unknown>;
  const services = (attrs.services || {}) as Record<string, { offered?: boolean; quote?: boolean; price_from?: number }>;
  const service = (raw?: { offered?: boolean; quote?: boolean; price_from?: number }): Service => ({ offered: Boolean(raw?.offered), quote: Boolean(raw?.quote), price_from: s(raw?.price_from) });
  return {
    ...base,
    title: s(plan.title),
    description: s(plan.description),
    style: s(plan.style),
    readiness: (["concept", "developed_design", "permit_set_signed", "construction_set"].includes(String(plan.readiness)) ? plan.readiness : "concept") as PlanDraft["readiness"],
    floors: s(plan.floors) || "1",
    bedrooms: s(plan.bedrooms),
    bathrooms: s(plan.bathrooms),
    toilets: s(plan.toilets),
    staff_quarters: Boolean(attrs.staff_quarters),
    built_area_m2: s(plan.built_area_m2),
    footprint_w: s(plan.footprint_w),
    footprint_d: s(plan.footprint_d),
    min_plot_w: s(plan.min_plot_w),
    min_plot_d: s(plan.min_plot_d),
    roof_type: s(attrs.roof_type),
    foundation_type: s(attrs.foundation_type),
    structure_type: s(attrs.structure_type),
    ceiling_height: s(plan.ceiling_height),
    features: Array.isArray(attrs.features) ? (attrs.features as string[]).join(", ") : "",
    cost_low: s(plan.cost_low),
    cost_high: s(plan.cost_high),
    finish_level: s(attrs.finish_level),
    cost_assumptions: s(attrs.cost_assumptions),
    included: { ...((attrs.included as Record<string, boolean>) || {}) },
    formats: Array.isArray(attrs.formats) ? (attrs.formats as string[]) : ["pdf"],
    sheet_size: s(attrs.sheet_size),
    scale: s(attrs.scale),
    signers: { ...base.signers, ...signers },
    packages: plan.packages?.length
      ? plan.packages.map((pkg) => ({
          id: pkg.id,
          name: s(pkg.name),
          price: s(pkg.price),
          license: (pkg.license || "single_build") as Package["license"],
          formats: pkg.formats || [],
          modifications: Boolean(pkg.modifications),
          revisions: s(pkg.revisions),
          delivery_days: s(pkg.delivery_days),
        }))
      : base.packages,
    services: { adaptation: service(services.adaptation), modification: service(services.modification) },
    seller: { ...base.seller, ...((attrs.seller as Record<string, string>) || {}) },
    declarations: {
      author: declarations.author === true,
      not_copied: declarations.not_copied === true,
      no_third_party: declarations.no_third_party === true,
      terms: declarations.terms === true,
      copyright_reg: s(declarations.copyright_reg),
    },
  };
}

/** Step that first fails, so "Publish" can jump the seller straight to it. */
export function firstBadStep(draft: PlanDraft, ctx: WizardCtx): WizardStep | null {
  for (const step of WIZARD_STEPS) {
    if (step === "review") continue;
    if (stepErrors(step, draft, ctx).length) return step;
  }
  return null;
}
