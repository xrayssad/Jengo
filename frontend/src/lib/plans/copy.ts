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

// ---------------------------------------------------------------- orders (paid outside Jengo)

/** Shown wherever an order waits for payment. Jengo never holds money. */
export const OFF_APP: Copy = {
  sw: "Malipo yanafanyika nje ya Jengo. Jengo haishikilii pesa wala haithibitishi malipo.",
  en: "Payment happens outside Jengo. Jengo does not hold money or confirm payments.",
};

export const SAFETY_TIPS: Copy[] = [
  { sw: "Lipa kwa namba iliyosajiliwa kwa jina la mbunifu, na hakikisha jina kabla ya kutuma.", en: "Pay to a number registered in the designer's name, and check the name before you send." },
  { sw: "Usitume pesa kwa mtu anayekuomba haraka au anayebadilisha namba.", en: "Do not send money to anyone who rushes you or changes the number." },
  { sw: "Ongea na mbunifu kwenye chat ya Jengo ili makubaliano yabaki kumbukumbu.", en: "Talk in the Jengo chat so the agreement stays on record." },
  { sw: "Picha ya muamala si uthibitisho kwa Jengo. Mbunifu ndiye anathibitisha amepokea.", en: "A payment screenshot is not proof for Jengo. The designer confirms receipt." },
  { sw: "Kukiwa na tatizo, bonyeza \"Ripoti tatizo\" kwenye oda.", en: "If something goes wrong, tap \"Report a problem\" on the order." },
];

/** Where a payment button would be while in-app payments are off. */
export const PAYMENTS_SOON: Copy = { sw: "Malipo ya ndani ya app yanakuja", en: "In-app payments are coming" };

export const ORDER = {
  order: { sw: "Agiza ramani", en: "Order this plan" },
  orderFree: { sw: "Pata ramani bure", en: "Get the plan free" },
  pickPackage: { sw: "Chagua kifurushi", en: "Choose a package" },
  noteLabel: { sw: "Ujumbe kwa mbunifu (si lazima)", en: "Note to the designer (optional)" },
  notePlaceholder: { sw: "Mfano: kiwanja changu ni 20×30 Mbezi", en: "For example: my plot is 20×30 in Mbezi" },
  accept: { sw: "Nakubali masharti ya leseni", en: "I accept the licence terms" },
  send: { sw: "Tuma oda", en: "Send order" },
  sentTitle: { sw: "Oda imetumwa", en: "Order sent" },
  sentNote: { sw: "Mbunifu atajibu kwenye chat. Ombi litaisha baada ya siku 14 bila jibu.", en: "The designer will answer in the chat. The request expires after 14 days without an answer." },
  view: { sw: "Angalia oda", en: "View order" },
  owned: { sw: "Una leseni ya ramani hii", en: "You hold a licence for this plan" },
  openOrder: { sw: "Una oda ya ramani hii", en: "You have an order for this plan" },
  mine: { sw: "Ununuzi wangu", en: "My purchases" },
  sales: { sw: "Oda za wateja", en: "Customer orders" },
  noOrders: { sw: "Bado hujaagiza ramani. Ukipata unayoipenda, bonyeza \"Agiza ramani\".", en: "No orders yet. When you find a plan you like, tap \"Order this plan\"." },
  noSales: { sw: "Bado hakuna oda. Ramani zilizochapishwa zikipata wateja, oda zitaonekana hapa.", en: "No orders yet. When buyers order your published plans, they show here." },
  orderNo: { sw: "Oda", en: "Order" },
  licence: { sw: "Leseni", en: "Licence" },
  licenceNo: { sw: "Namba ya leseni", en: "Licence number" },
  plan: { sw: "Ramani", en: "Plan" },
  price: { sw: "Bei", en: "Price" },
  listPrice: { sw: "Bei ya awali", en: "Listed price" },
  buyer: { sw: "Mnunuzi", en: "Buyer" },
  designer: { sw: "Mbunifu", en: "Designer" },
  licensee: { sw: "Mwenye leseni", en: "Licensee" },
  issued: { sw: "Imetolewa", en: "Issued" },
  expires: { sw: "Inaisha", en: "Expires" },
  buyerNote: { sw: "Ujumbe wa mnunuzi", en: "Buyer's note" },
  sellerNote: { sw: "Ujumbe wa mbunifu", en: "Designer's note" },
  paidNote: { sw: "Mnunuzi amesema amelipa", en: "The buyer says they paid" },
  files: { sw: "Faili za ramani", en: "Plan files" },
  filesLocked: { sw: "Faili zitafunguka mbunifu akithibitisha amepokea malipo.", en: "The files open once the designer confirms payment." },
  filesNone: { sw: "Faili bado zinakaguliwa. Jaribu tena baadaye au muulize mbunifu.", en: "The files are still being checked. Try again later or ask the designer." },
  download: { sw: "Pakua", en: "Download" },
  perDay: { sw: "Kila faili: upakuaji {n} kwa siku. Kiungo kinadumu dakika 5.", en: "Each file: {n} downloads a day. A link lasts 5 minutes." },
  stamped: { sw: "PDF zina ukurasa wa leseni na alama ya jina lako.", en: "PDFs carry a licence page and your name." },
  certificate: { sw: "Cheti cha leseni", en: "Licence certificate" },
  certDownload: { sw: "Pakua cheti (PDF)", en: "Download certificate (PDF)" },
  licenceVoid: { sw: "Leseni hii imesitishwa", en: "This licence is void" },
  verifyTitle: { sw: "Hakiki leseni", en: "Check a licence" },
  verifyNote: { sw: "Weka namba ya leseni (JL-...) kuona kama ni halali.", en: "Enter a licence number (JL-...) to see if it is valid." },
  verifyBtn: { sw: "Hakiki", en: "Check" },
  valid: { sw: "Leseni halali", en: "Valid licence" },
  invalid: { sw: "Leseni haitumiki", en: "Licence not valid" },
  notFound: { sw: "Hatukupata oda hii", en: "We could not find this order" },
  noLicence: { sw: "Hakuna leseni yenye namba hii", en: "No licence with this number" },
  // actions
  acceptOrder: { sw: "Kubali oda", en: "Accept order" },
  declineOrder: { sw: "Kataa", en: "Decline" },
  cancel: { sw: "Ghairi oda", en: "Cancel order" },
  markPaid: { sw: "Nimelipa", en: "I have paid" },
  markPaidNote: { sw: "Hii ni taarifa kwa mbunifu tu, si uthibitisho. Andika njia na muda wa malipo.", en: "This only tells the designer; it is not proof. Write how and when you paid." },
  release: { sw: "Nimepokea malipo, toa faili", en: "Payment received, release files" },
  releaseNote: { sw: "Thibitisha tu ukiwa umeona pesa kwenye akaunti yako. Mnunuzi atapata faili na leseni mara moja.", en: "Confirm only once the money is in your account. The buyer gets the files and licence at once." },
  confirm: { sw: "Nimepokea faili", en: "I received the files" },
  refund: { sw: "Nimerudisha pesa (nje ya app)", en: "I refunded (outside the app)" },
  refundNote: { sw: "Leseni itasitishwa na mnunuzi hataweza kupakua tena.", en: "The licence will be voided and the buyer can no longer download." },
  dispute: { sw: "Ripoti tatizo", en: "Report a problem" },
  disputeNote: { sw: "Eleza tatizo. Timu ya Jengo itaangalia oda na mazungumzo.", en: "Describe the problem. The Jengo team will look at the order and the chat." },
  disputeSent: { sw: "Tatizo limeripotiwa. Timu ya Jengo itawasiliana nanyi.", en: "Problem reported. The Jengo team will be in touch." },
  revoke: { sw: "Sitisha leseni", en: "Revoke access" },
  resolve: { sw: "Amua", en: "Resolve" },
  review: { sw: "Andika tathmini", en: "Write a review" },
  reviewed: { sw: "Umeshaandika tathmini. Asante!", en: "You reviewed this. Thank you!" },
  adjust: { sw: "Badilisha bei (si lazima)", en: "Change the price (optional)" },
  adjustLicence: { sw: "Leseni", en: "Licence" },
  noteOptional: { sw: "Ujumbe (si lazima)", en: "Note (optional)" },
  noteRequired: { sw: "Ujumbe kwa kumbukumbu", en: "Note for the record" },
  confirmBtn: { sw: "Thibitisha", en: "Confirm" },
  chat: { sw: "Fungua chat", en: "Open chat" },
  history: { sw: "Historia ya oda", en: "Order history" },
  awaitingBuyer: { sw: "Lipa mbunifu nje ya Jengo kwa njia mliyokubaliana, kisha bonyeza \"Nimelipa\".", en: "Pay the designer outside Jengo the way you agreed, then tap \"I have paid\"." },
  awaitingSeller: { sw: "Mnunuzi atakulipa nje ya Jengo. Ukipokea, toa faili.", en: "The buyer pays you outside Jengo. Once you receive it, release the files." },
  requestedBuyer: { sw: "Unasubiri mbunifu akubali oda.", en: "Waiting for the designer to accept." },
  requestedSeller: { sw: "Mteja anataka ramani hii. Kubali (unaweza kubadilisha bei) au kataa.", en: "A buyer wants this plan. Accept (you may change the price) or decline." },
  grantedBuyer: { sw: "Faili ziko tayari. Ukishazipakua na kuzikagua, bonyeza \"Nimepokea faili\".", en: "Files are ready. Once you have downloaded and checked them, tap \"I received the files\"." },
  disputedAll: { sw: "Tatizo linaangaliwa na timu ya Jengo.", en: "The Jengo team is looking at this problem." },
  open: { sw: "Wazi", en: "Open" },
  value: { sw: "Thamani ya mauzo", en: "Sales value" },
  sold: { sw: "Zilizouzwa", en: "Sold" },
  disputedCount: { sw: "Matatizo", en: "Problems" },
  orders: { sw: "Oda", en: "Orders" },
  resolution: { sw: "Uamuzi", en: "Decision" },
  payTitle: { sw: "Malipo", en: "Payment" },
  safety: { sw: "Vidokezo vya usalama", en: "Safety tips" },
} satisfies Record<string, Copy>;

export const ORDER_STATUS: Record<string, Copy> = {
  requested: { sw: "Imeombwa", en: "Requested" },
  awaiting_payment: { sw: "Inasubiri malipo", en: "Awaiting payment" },
  granted: { sw: "Faili zimetolewa", en: "Files released" },
  completed: { sw: "Imekamilika", en: "Completed" },
  declined: { sw: "Imekataliwa", en: "Declined" },
  cancelled: { sw: "Imeghairiwa", en: "Cancelled" },
  expired: { sw: "Imeisha muda", en: "Expired" },
  disputed: { sw: "Ina tatizo", en: "In dispute" },
  refunded: { sw: "Pesa imerudishwa", en: "Refunded" },
  revoked: { sw: "Leseni imesitishwa", en: "Access revoked" },
};

/** System lines in the plan chat ("[[order]] JO-XXXX event"). */
export const ORDER_EVENT: Record<string, Copy> = {
  requested: { sw: "Oda {code} imetumwa", en: "Order {code} sent" },
  accepted: { sw: "Mbunifu amekubali oda {code}. Malipo ni nje ya Jengo.", en: "The designer accepted order {code}. Payment is outside Jengo." },
  declined: { sw: "Oda {code} imekataliwa", en: "Order {code} was declined" },
  cancelled: { sw: "Oda {code} imeghairiwa", en: "Order {code} was cancelled" },
  expired: { sw: "Oda {code} imeisha muda", en: "Order {code} expired" },
  buyer_paid: { sw: "Mnunuzi amesema amelipa oda {code}", en: "The buyer says they paid for order {code}" },
  granted: { sw: "Faili za oda {code} zimetolewa, leseni imetolewa", en: "Files for order {code} released, licence issued" },
  completed: { sw: "Mnunuzi amepokea faili za oda {code}", en: "The buyer received the files for order {code}" },
  disputed: { sw: "Tatizo limeripotiwa kwenye oda {code}", en: "A problem was reported on order {code}" },
  refunded: { sw: "Mbunifu amerudisha pesa ya oda {code}; leseni imesitishwa", en: "The designer refunded order {code}; licence voided" },
  revoked: { sw: "Jengo imesitisha leseni ya oda {code}", en: "Jengo revoked access for order {code}" },
  resolved_restore: { sw: "Jengo imeamua oda {code} iendelee", en: "Jengo decided order {code} continues" },
  resolved_revoke: { sw: "Jengo imesitisha leseni ya oda {code}", en: "Jengo revoked access for order {code}" },
  resolved_refunded: { sw: "Jengo imeandika pesa ya oda {code} imerudishwa", en: "Jengo recorded order {code} as refunded" },
  resolved_cancel: { sw: "Jengo imeghairi oda {code}", en: "Jengo cancelled order {code}" },
};

export const DISPUTE_REASONS: Record<string, Copy> = {
  not_paid: { sw: "Sijapokea malipo", en: "Payment not received" },
  files_wrong: { sw: "Faili si sahihi", en: "Wrong files" },
  files_missing: { sw: "Faili hazijafika", en: "Files missing" },
  no_response: { sw: "Hajibu", en: "No response" },
  other: { sw: "Nyingine", en: "Other" },
};

export const RESOLUTIONS: Record<string, Copy> = {
  restore: { sw: "Endelea na oda", en: "Continue the order" },
  revoke: { sw: "Sitisha leseni", en: "Revoke access" },
  refunded: { sw: "Pesa imerudishwa", en: "Record refund" },
  cancel: { sw: "Ghairi oda", en: "Cancel order" },
};

export const LICENCE_TERMS: Copy[] = [
  { sw: "Leseni ni yako tu; haihamishwi kwa mtu mwingine.", en: "The licence is yours alone; it is non-transferable." },
  { sw: "Huwezi kuuza, kushiriki wala kuchapisha ramani.", en: "No resale, sharing or publishing of the plan." },
  { sw: "Mbunifu anabaki na hakimiliki.", en: "The designer keeps the copyright." },
  { sw: "Ramani si kibali cha ujenzi.", en: "A plan is not a building permit." },
];

// ---------------------------------------------------------------- reviews

export const REVIEW_CATEGORIES: Record<"accuracy" | "quality" | "communication" | "speed", Copy> = {
  accuracy: { sw: "Usahihi wa ramani", en: "Plan accuracy" },
  quality: { sw: "Ubora wa michoro", en: "Drawing quality" },
  communication: { sw: "Mawasiliano", en: "Communication" },
  speed: { sw: "Kasi ya kuwasilisha", en: "Delivery speed" },
};

export const REVIEW = {
  title: { sw: "Tathmini", en: "Reviews" },
  none: { sw: "Bado hakuna tathmini. Tathmini huandikwa na wanunuzi waliothibitishwa tu.", en: "No reviews yet. Only verified buyers can review." },
  verified: { sw: "Mnunuzi aliyethibitishwa", en: "Verified buyer" },
  count: { sw: "tathmini {n}", en: "{n} reviews" },
  countOne: { sw: "tathmini 1", en: "1 review" },
  text: { sw: "Maoni yako (si lazima)", en: "Your comments (optional)" },
  send: { sw: "Tuma tathmini", en: "Send review" },
  thanks: { sw: "Asante kwa tathmini yako", en: "Thank you for your review" },
  reply: { sw: "Jibu", en: "Reply" },
  replyFrom: { sw: "Jibu la mbunifu", en: "Designer's reply" },
  replySend: { sw: "Tuma jibu", en: "Send reply" },
  replyOnce: { sw: "Unaweza kujibu mara moja tu.", en: "You can reply once." },
  report: { sw: "Ripoti tathmini", en: "Report review" },
  hidden: { sw: "Imefichwa", en: "Hidden" },
  hide: { sw: "Ficha", en: "Hide" },
  show: { sw: "Onyesha", en: "Show" },
  stars: { sw: "nyota {n} kati ya 5", en: "{n} of 5 stars" },
} satisfies Record<string, Copy>;

// ---------------------------------------------------------------- extras

export const EXTRA = {
  share: { sw: "Shiriki WhatsApp", en: "Share on WhatsApp" },
  shareText: { sw: "Angalia ramani hii kwenye Jengo: {t}", en: "See this plan on Jengo: {t}" },
  shareDesigner: { sw: "Angalia mbunifu huyu kwenye Jengo: {t}", en: "See this designer on Jengo: {t}" },
  materials: { sw: "Omba bei ya vifaa", en: "Ask for material prices" },
  materialsNote: { sw: "Wauzaji wa vifaa watakutumia bei kwa nyumba hii.", en: "Material sellers send you prices for this house." },
  compare: { sw: "Linganisha", en: "Compare" },
  compareAdd: { sw: "Ongeza kulinganisha", en: "Add to compare" },
  compareOn: { sw: "Kwenye ulinganisho", en: "In comparison" },
  compareFull: { sw: "Unaweza kulinganisha ramani 3 tu", en: "You can compare up to 3 plans" },
  compareTitle: { sw: "Linganisha ramani", en: "Compare plans" },
  compareEmpty: { sw: "Chagua hadi ramani 3 kwa kubonyeza \"Ongeza kulinganisha\" kwenye ramani.", en: "Pick up to 3 plans with \"Add to compare\" on a plan page." },
  compareOpen: { sw: "Linganisha ({n})", en: "Compare ({n})" },
  remove: { sw: "Ondoa", en: "Remove" },
  saved: { sw: "Nilizohifadhi", en: "Saved" },
  savedPlans: { sw: "Ramani nilizohifadhi", en: "Saved plans" },
  savedDesigners: { sw: "Wabunifu niliowahifadhi", en: "Saved designers" },
  savedNone: { sw: "Bado hujahifadhi ramani. Bonyeza alama ya kuhifadhi kwenye ramani unayoipenda.", en: "No saved plans yet. Tap the save mark on a plan you like." },
  savedNoneDesigners: { sw: "Bado hujahifadhi mbunifu.", en: "No saved designers yet." },
  saveDesigner: { sw: "Hifadhi mbunifu", en: "Save designer" },
  savedDesigner: { sw: "Umehifadhi", en: "Saved" },
  emptySell: { sw: "Uza ramani yako", en: "Sell your plan" },
  emptySellNote: { sw: "Wewe ni mbunifu? Weka ramani yako ya kwanza Jengo.", en: "Are you a designer? Put your first plan on Jengo." },
  emptyRequestNote: { sw: "Hukuona unachotaka? Wabunifu watakuchorea.", en: "Not finding it? Designers will draw one for you." },
  analytics: { sw: "Takwimu za ramani", en: "Plan analytics" },
  rating: { sw: "Ukadiriaji", en: "Rating" },
} satisfies Record<string, Copy>;

export const REQUEST_STATUS: Record<string, Copy> = {
  open: { sw: "Wazi", en: "Open" },
  awarded: { sw: "Mmekubaliana", en: "Engaged" },
  completed: { sw: "Imekamilika", en: "Completed" },
  closed: { sw: "Imefungwa", en: "Closed" },
  expired: { sw: "Imeisha muda", en: "Expired" },
};

export const REQUEST_FLOW = {
  decline: { sw: "Kataa bei", en: "Decline quote" },
  complete: { sw: "Kazi imekamilika", en: "Work completed" },
  completeNote: { sw: "Bonyeza mbunifu akishakukabidhi ramani. Kisha utaweza kuandika tathmini.", en: "Tap once the designer has handed over the plan. Then you can write a review." },
  engaged: { sw: "Kazi nilizopewa", en: "Jobs I won" },
  engagedNone: { sw: "Bado hujapewa kazi. Bei zako zikikubaliwa, kazi zitaonekana hapa.", en: "No jobs yet. When a quote is accepted, the job shows here." },
  client: { sw: "Mteja", en: "Client" },
} satisfies Record<string, Copy>;

/** The Ramani card in the "+" post flow (/weka-tangazo step 1) and its sheet. */
export const POST_ENTRY = {
  name: { sw: "Ramani", en: "House plans" },
  hint: { sw: "Uza ramani za nyumba au jitangaze kama mbunifu", en: "Sell house plans or advertise as a designer" },
  sheetTitle: { sw: "Ramani: unataka kufanya nini?", en: "House plans: what would you like to do?" },
  plan: { sw: "Weka ramani", en: "Post a plan" },
  planHint: { sw: "Maelezo, sampuli, vifurushi na bei. Rasimu inahifadhiwa.", en: "Details, samples, packages and prices. Your draft is saved." },
  profile: { sw: "Wasifu wa mbunifu", en: "Designer profile" },
  profileHint: { sw: "Unda au hariri wasifu wako na usajili (hiari).", en: "Create or edit your profile and registration (optional)." },
  mine: { sw: "Ramani zangu", en: "My plans" },
  mineHint: { sw: "Ramani, oda za wateja na wasifu wako wa mbunifu", en: "Your plans, customer orders and designer profile" },
  saved: { sw: "Ramani ulizohifadhi", en: "Saved house plans" },
  savedHint: { sw: "Ramani na wabunifu uliowahifadhi", en: "Plans and designers you saved" },
  search: { sw: "Tafuta kwenye ramani za nyumba", en: "Search house plans" },
  searchHint: { sw: "Ramani za nyumba kutoka kwa wabunifu", en: "House plans from designers" },
} as const;
