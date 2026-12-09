/** Ramani copy in Swahili and English. Legal text lives here and nowhere else. */

export type Copy = { sw: string; en: string };
export type Lang = "sw" | "en";

export function pick(copy: Copy | undefined, lang: Lang): string {
  if (!copy) return "";
  return lang === "sw" ? copy.sw : copy.en;
}

/** Shown on plan pages, in the seller wizard and in the request flow. Review with a lawyer before launch. */
export const LEGAL: Record<"permit" | "signatures" | "estimate" | "copyright" | "general", Copy> = {
  permit: {
    sw: "Ramani hii si kibali cha ujenzi. Kibali hutolewa na mamlaka ya mipango (Bara: halmashauri; Zanzibar: Development Control Unit).",
    en: "This plan is not a building permit. Permits are issued by the planning authority (Mainland: the local council; Zanzibar: the Development Control Unit).",
  },
  signatures: {
    sw: "Michoro ya kibali (Bara) inahitaji saini na muhuri wa wataalamu waliosajiliwa (mbunifu, mhandisi wa miundo) na ramani ya upimaji ya mpima aliyesajiliwa. Stone Town ina miongozo yake.",
    en: "Permit drawings (Mainland) need the signature and stamp of registered professionals (architect, structural engineer) and a survey plan from a registered surveyor. Stone Town has its own guidelines.",
  },
  estimate: {
    sw: "Makadirio ya gharama ni ya kukisia; bei za vifaa na ufundi hubadilika.",
    en: "Cost estimates are a guess; material and labour prices change.",
  },
  copyright: {
    sw: "Ramani zinalindwa na hakimiliki. Leseni uliyonunua inaonyesha unachoruhusiwa. Huwezi kuziuza tena.",
    en: "Plans are protected by copyright. Your licence says what you may do. You cannot resell them.",
  },
  general: {
    sw: "Hii ni taarifa ya jumla, si ushauri wa kisheria.",
    en: "This is general information, not legal advice.",
  },
};

export const PERMIT_STEPS: { title: Copy; body: Copy }[] = [
  {
    title: { sw: "Hakiki hati na matumizi ya ardhi", en: "Check the title and zoning" },
    body: { sw: "Hakikisha kiwanja kina hati halali na matumizi yanaruhusu nyumba unayotaka.", en: "Make sure the plot has a valid title and its zoning allows the house you want." },
  },
  {
    title: { sw: "Shirikisha wataalamu waliosajiliwa", en: "Engage registered professionals" },
    body: { sw: "Mbunifu (AQRB), mhandisi wa miundo (ERB) na mpima aliyesajiliwa husaini michoro.", en: "An architect (AQRB), a structural engineer (ERB) and a registered surveyor sign the drawings." },
  },
  {
    title: { sw: "Wasilisha michoro", en: "Submit the drawings" },
    body: { sw: "Peleka michoro na nyaraka kwa mamlaka ya mipango ya eneo lako.", en: "Hand the drawings and documents to your planning authority." },
  },
  {
    title: { sw: "Ukaguzi wa kitaalamu", en: "Technical review" },
    body: { sw: "Mamlaka hukagua michoro na inaweza kuomba marekebisho.", en: "The authority reviews the drawings and may ask for changes." },
  },
  {
    title: { sw: "Kibali", en: "Permit" },
    body: { sw: "Ukipewa kibali, jenga kwa mujibu wa michoro iliyoidhinishwa.", en: "Once the permit is granted, build to the approved drawings." },
  },
];

export const CONCEPT_LABEL: Copy = { sw: "Ramani ya wazo, haijasainiwa kwa kibali", en: "Concept plan, not signed for a permit" };
export const ESTIMATE_LABEL: Copy = { sw: "Makadirio (estimate), si nukuu ya bei", en: "Estimate (makadirio), not a quotation" };
export const VERIFIED_MARK: Copy = { sw: "Imehakikiwa", en: "Verified" };
export const TYPICAL_SETBACKS: Copy = {
  sw: "Umbali wa kawaida tu. Thibitisha na mamlaka ya mipango.",
  en: "Typical distances only. Confirm with the planning authority.",
};

export const READINESS: Record<string, { label: Copy; note: Copy; short?: Copy }> = {
  concept: { label: { sw: "Wazo", en: "Concept" }, note: CONCEPT_LABEL },
  developed_design: { label: { sw: "Muundo kamili", en: "Developed design" }, short: { sw: "Muundo kamili", en: "Developed" }, note: { sw: "Michoro ya kina, bado haijasainiwa", en: "Detailed drawings, not yet signed" } },
  permit_set_signed: { label: { sw: "Seti ya kibali (imesainiwa)", en: "Signed permit set" }, short: { sw: "Imesainiwa", en: "Signed" }, note: { sw: "Imesainiwa na wataalamu waliosajiliwa", en: "Signed by registered professionals" } },
  construction_set: { label: { sw: "Seti ya ujenzi", en: "Construction set" }, short: { sw: "Seti ya ujenzi", en: "Construction" }, note: { sw: "Michoro kamili ya ujenzi", en: "Full construction drawings" } },
};

export const STYLES: Record<string, Copy> = {
  modern: { sw: "Kisasa", en: "Modern" },
  flat_roof: { sw: "Paa bapa", en: "Flat roof" },
  gable: { sw: "Paa la pembe", en: "Gable" },
  maisonette: { sw: "Maisonette", en: "Maisonette" },
  bungalow: { sw: "Bungalow", en: "Bungalow" },
  storey: { sw: "Ghorofa", en: "Storey" },
  commercial: { sw: "Biashara", en: "Commercial" },
  other: { sw: "Nyingine", en: "Other" },
};

export const ROOFS: Record<string, Copy> = {
  gable: { sw: "Pembe (gable)", en: "Gable" },
  hip: { sw: "Hip", en: "Hip" },
  flat: { sw: "Bapa", en: "Flat" },
  mono_pitch: { sw: "Mteremko mmoja", en: "Mono pitch" },
  concealed: { sw: "Lililofichwa", en: "Concealed" },
  other: { sw: "Jingine", en: "Other" },
};

export const FOUNDATIONS: Record<string, Copy> = {
  strip: { sw: "Strip", en: "Strip" },
  raft: { sw: "Raft", en: "Raft" },
  pad: { sw: "Pad", en: "Pad" },
  pile: { sw: "Pile", en: "Pile" },
  other: { sw: "Nyingine", en: "Other" },
};

export const STRUCTURES: Record<string, Copy> = {
  load_bearing: { sw: "Kuta za kubeba", en: "Load-bearing walls" },
  rc_frame: { sw: "Fremu ya zege", en: "RC frame" },
  steel: { sw: "Chuma", en: "Steel" },
  timber: { sw: "Mbao", en: "Timber" },
  other: { sw: "Nyingine", en: "Other" },
};

export const FINISHES: Record<string, Copy> = {
  basic: { sw: "Kawaida", en: "Basic" },
  standard: { sw: "Wastani", en: "Standard" },
  premium: { sw: "Hadhi ya juu", en: "Premium" },
};

export const INCLUDED: Record<string, Copy> = {
  floor_plans: { sw: "Ramani za sakafu", en: "Floor plans" },
  elevations: { sw: "Mionekano (elevations)", en: "Elevations" },
  sections: { sw: "Sehemu (sections)", en: "Sections" },
  foundation_plan: { sw: "Ramani ya msingi", en: "Foundation plan" },
  roof_plan: { sw: "Ramani ya paa", en: "Roof plan" },
  structural: { sw: "Michoro ya miundo", en: "Structural drawings" },
  electrical: { sw: "Umeme", en: "Electrical layout" },
  plumbing: { sw: "Mabomba", en: "Plumbing layout" },
  schedules: { sw: "Ratiba ya milango na madirisha", en: "Door and window schedule" },
  boq: { sw: "BoQ (makadirio ya vifaa)", en: "BoQ" },
  renders_3d: { sw: "Picha za 3D", en: "3D renders" },
  specifications: { sw: "Maelezo ya kiufundi", en: "Specifications" },
};

export const FORMATS: Record<string, Copy> = {
  pdf: { sw: "PDF", en: "PDF" },
  dwg: { sw: "DWG", en: "DWG" },
  dxf: { sw: "DXF", en: "DXF" },
  model_3d: { sw: "Modeli ya 3D", en: "3D model" },
  images: { sw: "Picha", en: "Images" },
};

export const LICENSES: Record<string, { label: Copy; note: Copy }> = {
  single_build: { label: { sw: "Ujenzi mmoja", en: "Single build" }, note: { sw: "Jenga nyumba moja kwa ramani hii.", en: "Build one house from this plan." } },
  unlimited_build: { label: { sw: "Ujenzi bila kikomo", en: "Unlimited builds" }, note: { sw: "Jenga mara nyingi kadri unavyotaka.", en: "Build as many times as you like." } },
  study_set: { label: { sw: "Seti ya kujifunza", en: "Study set" }, note: { sw: "Kwa kusoma na kupanga tu, si kwa ujenzi.", en: "For study and planning only, not for building." } },
};

export const SELLER_TYPES: Record<string, Copy> = {
  architect: { sw: "Mbunifu majengo aliyesajiliwa", en: "Registered architect" },
  design_firm: { sw: "Kampuni ya usanifu", en: "Design firm" },
  draftsman: { sw: "Fundi mchoraji", en: "Draftsman / technician" },
  structural_engineer: { sw: "Mhandisi wa miundo", en: "Structural engineer" },
  quantity_surveyor: { sw: "Mkadiriaji majenzi (QS)", en: "Quantity surveyor" },
};

export const SERVICES: Record<string, Copy> = {
  custom_plans: { sw: "Ramani maalum", en: "Custom plans" },
  plan_adaptation: { sw: "Kurekebisha ramani kwa kiwanja", en: "Plan adaptation to plot" },
  permit_processing: { sw: "Kufuatilia kibali", en: "Permit processing" },
  boq: { sw: "BoQ", en: "BoQ" },
  supervision: { sw: "Usimamizi wa ujenzi", en: "Site supervision" },
  visualization_3d: { sw: "Picha za 3D", en: "3D visualization" },
};

export const REPORT_REASONS: Record<string, Copy> = {
  copyright: { sw: "Ukiukaji wa hakimiliki", en: "Copyright infringement" },
  copied_design: { sw: "Ramani imenakiliwa", en: "Copied design" },
  misleading_registration: { sw: "Usajili wa kupotosha", en: "Misleading registration claim" },
  scam: { sw: "Utapeli", en: "Scam" },
  harassment: { sw: "Matusi au unyanyasaji", en: "Abuse or harassment" },
  spam: { sw: "Ujumbe taka", en: "Spam" },
  other: { sw: "Nyingine", en: "Other" },
};

/** Which reasons fit each report target. */
export const REPORT_REASONS_FOR: Record<"plan" | "designer" | "user", string[]> = {
  plan: ["copyright", "copied_design", "misleading_registration", "scam", "other"],
  designer: ["copyright", "copied_design", "misleading_registration", "scam", "other"],
  user: ["harassment", "scam", "spam", "other"],
};

export const REGIONS = [
  "Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Katavi", "Kigoma", "Kilimanjaro", "Lindi",
  "Manyara", "Mara", "Mbeya", "Morogoro", "Mtwara", "Mwanza", "Njombe", "Pwani", "Rukwa", "Ruvuma", "Shinyanga",
  "Simiyu", "Singida", "Songwe", "Tabora", "Tanga", "Unguja", "Pemba",
];

/** Short UI strings used across the Ramani screens. */
export const UI = {
  tile: { sw: "Ramani", en: "Plans" },
  tileLong: { sw: "Ramani za nyumba", en: "House plans" },
  listNote: { sw: "Ramani za nyumba kutoka kwa wabunifu", en: "House plans from designers" },
  from: { sw: "kuanzia TSh {n}", en: "from TSh {n}" },
  fromWord: { sw: "kuanzia", en: "from" },
  beds: { sw: "vyumba {n}", en: "{n} bed" },
  floors: { sw: "ghorofa {n}", en: "{n} floor" },
  plotMin: { sw: "kiwanja {w}×{d} m", en: "plot {w}×{d} m" },
  search: { sw: "Tafuta: bungalow, vyumba 3, BoQ", en: "Search: bungalow, 3 bedrooms, BoQ" },
  filters: { sw: "Chuja", en: "Filters" },
  sort: { sw: "Panga", en: "Sort" },
  results: { sw: "ramani {n}", en: "{n} plans" },
  none: { sw: "Hakuna ramani zinazolingana", en: "No plans match" },
  noneHint: { sw: "Ondoa baadhi ya vichujio au omba ramani maalum.", en: "Clear some filters or ask for a custom plan." },
  clear: { sw: "Ondoa vyote", en: "Clear all" },
  show: { sw: "Onyesha ramani", en: "Show plans" },
  request: { sw: "Omba ramani maalum", en: "Request a custom plan" },
  requestNote: { sw: "Eleza kiwanja na mahitaji yako, wabunifu watakutumia bei.", en: "Describe your plot and needs; designers send you quotes." },
  designers: { sw: "Wabunifu", en: "Designers" },
  sell: { sw: "Uza ramani", en: "Sell a plan" },
  mine: { sw: "Ramani zangu", en: "My plans" },
  fitTitle: { sw: "Inafaa kiwanja changu?", en: "Does it fit my plot?" },
  plotWidth: { sw: "Upana wa kiwanja (m)", en: "Plot width (m)" },
  plotDepth: { sw: "Urefu wa kiwanja (m)", en: "Plot depth (m)" },
  front: { sw: "Mbele", en: "Front" },
  rear: { sw: "Nyuma", en: "Rear" },
  side: { sw: "Pembeni", en: "Sides" },
  setbacks: { sw: "Umbali kutoka mipaka (m)", en: "Setbacks (m)" },
  check: { sw: "Angalia", en: "Check" },
  fits: { sw: "Inafaa", en: "Fits" },
  tight: { sw: "Inabana", en: "Tight" },
  no: { sw: "Haifai", en: "Does not fit" },
  unknown: { sw: "Hatuna vipimo vya kutosha", en: "Not enough measurements" },
  margin: { sw: "Nafasi iliyobaki: {n} m", en: "Spare room: {n} m" },
  rotated: { sw: "Imegeuzwa ili itoshee", en: "Turned to fit" },
  short: { sw: "Inapungua: {n} m", en: "Short by: {n} m" },
  buildable: { sw: "Eneo la kujenga", en: "Buildable area" },
  footprint: { sw: "Nyumba", en: "House" },
  packages: { sw: "Vifurushi na leseni", en: "Packages and licences" },
  included: { sw: "Kilichomo", en: "What is included" },
  estimate: { sw: "Gharama ya kujenga", en: "Build cost" },
  details: { sw: "Maelezo", en: "Details" },
  previews: { sw: "Sampuli (zenye alama)", en: "Samples (watermarked)" },
  signers: { sw: "Wataalamu waliosaini", en: "Signed by" },
  architect: { sw: "Mbunifu", en: "Architect" },
  engineer: { sw: "Mhandisi wa miundo", en: "Structural engineer" },
  surveyor: { sw: "Mpima", en: "Surveyor" },
  validUntil: { sw: "hadi {d}", en: "until {d}" },
  seller: { sw: "Mbunifu", en: "Designer" },
  call: { sw: "Piga simu", en: "Call" },
  whatsapp: { sw: "WhatsApp", en: "WhatsApp" },
  message: { sw: "Tuma ujumbe", en: "Message" },
  ask: { sw: "Uliza bei", en: "Ask the price" },
  save: { sw: "Hifadhi", en: "Save" },
  saved: { sw: "Imehifadhiwa", en: "Saved" },
  report: { sw: "Ripoti", en: "Report" },
  reportSent: { sw: "Asante. Timu ya Jengo itakagua.", en: "Thank you. The Jengo team will review it." },
  permitSteps: { sw: "Hatua za kupata kibali", en: "Steps to get a permit" },
  related: { sw: "Pia angalia", en: "Also see" },
  plots: { sw: "Viwanja", en: "Plots" },
  materials: { sw: "Vifaa vya ujenzi", en: "Building materials" },
  builders: { sw: "Mafundi", en: "Builders" },
  views: { sw: "{n} wameona", en: "{n} views" },
  revisions: { sw: "marekebisho {n}", en: "{n} revisions" },
  days: { sw: "siku {n}", en: "{n} days" },
  modifications: { sw: "Unaruhusiwa kubadilisha", en: "Modifications allowed" },
  adaptation: { sw: "Kurekebisha kwa kiwanja chako", en: "Adapt to your plot" },
  modification: { sw: "Mabadiliko maalum", en: "Custom changes" },
  quote: { sw: "Kwa makubaliano", en: "On quote" },
  plotBlock: { sw: "Ramani zinazofaa kiwanja hiki", en: "Plans that fit this plot" },
  takedown: { sw: "Taarifa ya kuondoa (hakimiliki)", en: "Notice and takedown" },
  loginToContact: { sw: "Ingia ili uwasiliane na mbunifu", en: "Log in to contact the designer" },
  responseHour: { sw: "Hujibu ndani ya saa 1", en: "Replies within an hour" },
  responseDay: { sw: "Hujibu ndani ya siku 1", en: "Replies within a day" },
} satisfies Record<string, Copy>;

export function fill(text: string, vars: Record<string, string | number>): string {
  let out = text;
  for (const [key, value] of Object.entries(vars)) out = out.replaceAll(`{${key}}`, String(value));
  return out;
}
