"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ImagePlus, Plus, ShieldCheck, Trash2 } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import JengoLoader from "@/components/JengoLoader";
import ScreenHeader from "@/components/ScreenHeader";
import LegalNotes from "@/components/plans/LegalNotes";
import PlanCard from "@/components/plans/PlanCard";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import {
  createPlan,
  deletePlanMedia,
  fetchMyDesigner,
  fetchPlan,
  submitRegistration,
  publishPlan,
  updatePlan,
  uploadPlanMedia,
  type MyDesigner,
  type Plan,
  type PlanMedia,
} from "@/lib/plans/api";
import {
  CONCEPT_LABEL,
  ESTIMATE_LABEL,
  FINISHES,
  FORMATS,
  FOUNDATIONS,
  INCLUDED,
  LICENSES,
  READINESS,
  ROOFS,
  SELLER_TYPES,
  STRUCTURES,
  STYLES,
  UI,
  VERIFIED_MARK,
  type Copy,
} from "@/lib/plans/copy";
import DeliverableFiles from "@/components/plans/DeliverableFiles";
import { emptyDraft, emptyPackage, firstBadStep, fromPlan, PLAN_READINESS_RULES, readinessAllowed, SIGNED, stepErrors, toPayload, WIZARD_STEPS, type PlanDraft, type RegistrationLevel, type WizardStep } from "@/lib/plans/wizard";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

const T = {
  title: { sw: "Uza ramani", en: "Sell a plan" },
  step: { sw: "Hatua {n} kati ya {m}", en: "Step {n} of {m}" },
  back: { sw: "Rudi", en: "Back" },
  next: { sw: "Endelea", en: "Next" },
  publish: { sw: "Chapisha", en: "Publish" },
  saving: { sw: "Inahifadhi…", en: "Saving…" },
  seller: { sw: "Wewe ni nani? (hiari)", en: "Who are you? (optional)" },
  sellerHint: {
    sw: "Hatua hii ni ya hiari. Ramani ya wazo haihitaji usajili wala wasifu wa mbunifu.",
    en: "This step is optional. A concept plan needs no registration and no designer profile.",
  },
  sellerType: { sw: "Wewe ni", en: "You are" },
  sellerName: { sw: "Jina litakaloonekana", en: "Name shown on the plan" },
  sellerPhone: { sw: "Simu ya wateja", en: "Phone for buyers" },
  sellerWhatsapp: { sw: "WhatsApp (hiari)", en: "WhatsApp (optional)" },
  regTitle: { sw: "Usajili wa kitaaluma (hiari)", en: "Professional registration (optional)" },
  regBody: { sw: "Bodi", en: "Body" },
  regNumber: { sw: "Namba ya usajili", en: "Registration number" },
  regExpiry: { sw: "Tarehe ya kuisha", en: "Expiry date" },
  regSave: { sw: "Hifadhi usajili", en: "Save registration" },
  regPending: { sw: "Usajili haujahakikiwa. Admin ataukagua.", en: "Registration not verified yet. An admin will check it." },
  regRejected: { sw: "Usajili wako wa mwisho haukukubaliwa. Unaweza kutuma upya.", en: "Your last registration was not accepted. You can send it again." },
  skip: { sw: "Ruka hatua hii", en: "Skip this step" },
  lockDeveloped: {
    sw: "Imefungwa: weka namba ya usajili (AQRB au ERB) hapo juu ili kufungua.",
    en: "Locked: enter a registration number (AQRB or ERB) above to unlock.",
  },
  lockSigned: {
    sw: "Imefungwa: inahitaji usajili uliohakikiwa na admin (AQRB, na ERB kwa ramani za kibali). Tuma usajili, kisha subiri uhakiki.",
    en: "Locked: needs a registration verified by an admin (AQRB, plus ERB for permit sets). Send your registration, then wait for the check.",
  },
  promote: { sw: "Jitangaze kama mbunifu (hiari)", en: "Advertise as a designer (optional)" },
  noProfile: { sw: "Tengeneza wasifu wa mbunifu kwanza.", en: "Create your designer profile first." },
  makeProfile: { sw: "Tengeneza wasifu", en: "Create profile" },
  editProfile: { sw: "Badilisha wasifu", en: "Edit profile" },
  notVerified: {
    sw: "Usajili ni hiari. Ramani za kibali (zenye sahihi) na za ujenzi zinahitaji usajili uliothibitishwa na admin.",
    en: "Registration is optional. Permit-ready (signed) and construction sets need a registration verified by an admin.",
  },
  readiness: { sw: "Ramani iko hatua gani?", en: "How ready is the plan?" },
  details: { sw: "Maelezo ya ramani", en: "Plan details" },
  name: { sw: "Jina la ramani", en: "Plan title" },
  description: { sw: "Maelezo", en: "Description" },
  style: { sw: "Mtindo", en: "Style" },
  floors: { sw: "Ghorofa", en: "Floors" },
  bedrooms: { sw: "Vyumba vya kulala", en: "Bedrooms" },
  bathrooms: { sw: "Mabafu", en: "Bathrooms" },
  toilets: { sw: "Vyoo", en: "Toilets" },
  staff: { sw: "Nyumba ya mfanyakazi", en: "Staff quarters" },
  area: { sw: "Eneo la nyumba (m²)", en: "Built-up area (m²)" },
  footprint: { sw: "Kipimo cha nyumba: upana × urefu (m)", en: "Footprint: width × depth (m)" },
  minPlot: { sw: "Kiwanja cha chini: upana × urefu (m)", en: "Minimum plot: width × depth (m)" },
  roof: { sw: "Paa", en: "Roof" },
  foundation: { sw: "Msingi", en: "Foundation" },
  structure: { sw: "Muundo", en: "Structure" },
  ceiling: { sw: "Urefu wa dari (m)", en: "Ceiling height (m)" },
  features: { sw: "Sifa (tenganisha kwa koma)", en: "Features (comma separated)" },
  cost: { sw: "Makadirio ya gharama ya kujenga (TSh)", en: "Estimated build cost (TSh)" },
  low: { sw: "Chini", en: "Low" },
  high: { sw: "Juu", en: "High" },
  finish: { sw: "Kiwango cha umaliziaji", en: "Finish level" },
  assumptions: { sw: "Dhana za makadirio", en: "Estimate assumptions" },
  media: { sw: "Picha na sampuli", en: "Pictures and samples" },
  cover: { sw: "Picha kuu (render)", en: "Cover render" },
  gallery: { sw: "Picha zaidi (renders, mifano iliyojengwa)", en: "More pictures (renders, built examples)" },
  previews: { sw: "Sampuli za michoro (PDF au picha)", en: "Sample sheets (PDF or images)" },
  previewNote: {
    sw: "Jengo inatengeneza nakala ndogo zenye alama \"JENGO PREVIEW\" na namba ya ramani. Faili asili haionyeshwi kwa umma.",
    en: "Jengo makes small copies marked \"JENGO PREVIEW\" with the plan code. The original file is never public.",
  },
  add: { sw: "Ongeza", en: "Add" },
  uploading: { sw: "Inapakia…", en: "Uploading…" },
  packagesStep: { sw: "Kilichomo na bei", en: "What is included and prices" },
  formats: { sw: "Muundo wa faili", en: "File formats" },
  sheet: { sw: "Ukubwa wa karatasi", en: "Sheet size" },
  scale: { sw: "Skeli (mf. 1:100)", en: "Scale (e.g. 1:100)" },
  pkgName: { sw: "Jina la kifurushi", en: "Package name" },
  price: { sw: "Bei (TSh)", en: "Price (TSh)" },
  license: { sw: "Leseni", en: "Licence" },
  revisions: { sw: "Marekebisho", en: "Revisions" },
  delivery: { sw: "Siku za kukabidhi", en: "Delivery days" },
  modifications: { sw: "Ruhusu kubadilisha (hakimiliki)", en: "Allow modifications (copyright release)" },
  addPkg: { sw: "Ongeza kifurushi", en: "Add package" },
  services: { sw: "Huduma za ziada", en: "Extra services" },
  priceFrom: { sw: "Bei kuanzia", en: "Price from" },
  onQuote: { sw: "Kwa makubaliano", en: "On quote" },
  signers: { sw: "Wataalamu waliosaini", en: "Professionals who signed" },
  archName: { sw: "Jina la mbunifu", en: "Architect name" },
  archNo: { sw: "Namba ya AQRB", en: "AQRB number" },
  archValid: { sw: "Usajili hadi", en: "Registration valid until" },
  engName: { sw: "Jina la mhandisi wa miundo", en: "Structural engineer name" },
  engNo: { sw: "Namba ya ERB", en: "ERB number" },
  survName: { sw: "Mpima (si lazima)", en: "Surveyor (optional)" },
  survNo: { sw: "Namba ya mpima", en: "Surveyor number" },
  declarations: { sw: "Matamko", en: "Declarations" },
  author: { sw: "Mimi ni mbunifu wa ramani hii au nina haki ya kuiuza.", en: "I am the author of this design or hold the rights to sell it." },
  notCopied: { sw: "Ramani hii haijanakiliwa kutoka kwa mbunifu mwingine.", en: "This design is not copied from another designer." },
  noThird: { sw: "Sampuli hazina kazi ya mtu mwingine yenye hakimiliki.", en: "The previews contain no third-party copyrighted material." },
  terms: {
    sw: "Ninakubali: leseni haziwezi kuhamishwa, ramani haziwezi kuuzwa tena, na mimi ninabaki na hakimiliki.",
    en: "I agree: licences are non-transferable, plans cannot be resold, and I keep the copyright.",
  },
  cosota: { sw: "Namba ya COSOTA/COSOZA (si lazima)", en: "COSOTA/COSOZA number (optional)" },
  review: { sw: "Hakiki na chapisha", en: "Preview and publish" },
  missing: { sw: "Bado kuna vitu vya kurekebisha:", en: "Still to fix:" },
  ready: { sw: "Iko tayari kuchapishwa.", en: "Ready to publish." },
  published: { sw: "Ramani imechapishwa", en: "Plan published" },
  view: { sw: "Angalia ramani", en: "View plan" },
  mine: { sw: "Ramani zangu", en: "My plans" },
  draftSaved: { sw: "Rasimu imehifadhiwa", en: "Draft saved" },
  required: { sw: "Inahitajika", en: "Required" },
} satisfies Record<string, Copy>;

const ERRORS: Record<string, Copy> = {
  readiness_unverified: {
    sw: "Kiwango hiki kimefungwa kwa usajili wako wa sasa. Chagua \"Ramani ya wazo\" au weka usajili.",
    en: "Your current registration does not unlock this level. Choose \"Concept\" or add a registration.",
  },
  title: { sw: "Andika jina la herufi 5 au zaidi.", en: "Write a title of at least 5 letters." },
  description: { sw: "Andika maelezo ya herufi 20 au zaidi.", en: "Write a description of at least 20 letters." },
  style: { sw: "Chagua mtindo.", en: "Choose a style." },
  floors: { sw: "Weka idadi ya ghorofa.", en: "Enter the number of floors." },
  bedrooms: { sw: "Weka idadi ya vyumba.", en: "Enter the number of bedrooms." },
  bathrooms: { sw: "Weka idadi ya mabafu.", en: "Enter the number of bathrooms." },
  built_area_m2: { sw: "Weka eneo la nyumba (m²).", en: "Enter the built-up area (m²)." },
  footprint: { sw: "Weka kipimo cha nyumba au kiwanja cha chini.", en: "Enter the footprint or the minimum plot." },
  cost: { sw: "Weka makadirio ya chini na ya juu, au acha yote wazi.", en: "Enter both low and high estimates, or leave both empty." },
  cover: { sw: "Weka picha kuu.", en: "Add a cover picture." },
  included: { sw: "Chagua angalau kitu kimoja kilichomo.", en: "Tick at least one item that is included." },
  packages: { sw: "Ongeza kifurushi kimoja au zaidi.", en: "Add at least one package." },
  "signers.architect_expired": { sw: "Usajili wa mbunifu umeisha muda.", en: "The architect's registration has expired." },
};

function errorText(key: string, c: (copy: Copy) => string): string {
  if (ERRORS[key]) return c(ERRORS[key]);
  if (key.startsWith("packages.")) return c({ sw: "Kamilisha kifurushi: jina, bei na leseni.", en: "Complete each package: name, price and licence." });
  if (key.startsWith("signers.")) return c({ sw: "Jaza majina na namba za wataalamu waliosaini.", en: "Fill in the names and numbers of the signing professionals." });
  if (key.startsWith("declarations.")) return c({ sw: "Kubali matamko yote manne.", en: "Accept all four declarations." });
  return key;
}

const STEP_TITLES: Record<WizardStep, Copy> = {
  seller: T.seller,
  details: T.details,
  media: T.media,
  packages: T.packagesStep,
  declarations: T.declarations,
  review: T.review,
};

export default function PlanWizard() {
  const router = useRouter();
  const params = useSearchParams();
  const { c } = usePlansCopy();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [draft, setDraft] = useState<PlanDraft>(emptyDraft);
  const [planId, setPlanId] = useState(params?.get("id") || "");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [media, setMedia] = useState<PlanMedia[]>([]);
  const [me, setMe] = useState<MyDesigner | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const loadMe = () =>
    fetchMyDesigner()
      .then((res) => {
        setMe(res);
        // A new plan starts with the account's seller identity; the seller can edit it.
        if (!params?.get("id") && res.account) {
          const account = res.account;
          setDraft((cur) => (cur.seller.name || cur.seller.phone ? cur : { ...cur, seller: { ...account } }));
        }
      })
      .catch(() => setMe({ profile: null, registrations: [], verified: false, registration_level: "none" }));

  useEffect(() => {
    void loadMe();
    const id = params?.get("id");
    if (id) {
      fetchPlan(id)
        .then((res) => {
          if (!res.is_owner) return;
          setPlan(res);
          setDraft(fromPlan(res));
          setMedia(res.media || []);
        })
        .catch(() => setPlanId(""));
    }
  }, [params]);

  const current = WIZARD_STEPS[step];
  const hasCover = media.some((m) => m.kind === "cover");
  const level: RegistrationLevel = me?.registration_level || (me?.verified ? "verified" : "none");
  const ctx = { level, hasCover };
  const lastReg = me?.registrations?.[0];
  const [reg, setReg] = useState({ body: "AQRB", number: "", expires_on: "" });
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState("");
  const saveRegistration = async () => {
    setRegBusy(true);
    setRegError("");
    try {
      await submitRegistration({ ...reg, holder_name: draft.seller.name });
      await loadMe();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "");
    } finally {
      setRegBusy(false);
    }
  };
  const setSeller = (patch: Partial<PlanDraft["seller"]>) => setDraft((cur) => ({ ...cur, seller: { ...cur.seller, ...patch } }));
  const errors = stepErrors(current, draft, ctx);
  const show = (key: string) => (tried && errors.includes(key) ? <span className="wizard-error">{errorText(key, c)}</span> : null);
  const set = <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => setDraft((cur) => ({ ...cur, [key]: value }));

  const persist = async (): Promise<string> => {
    const payload = toPayload(draft);
    if (planId) {
      const saved = await updatePlan(planId, payload);
      setPlan(saved);
      return planId;
    }
    const created = await createPlan(payload);
    setPlanId(created.id);
    setPlan(created);
    window.history.replaceState(window.history.state, "", `/plans/new?id=${created.id}`);
    return created.id;
  };

  const go = (next: number) => {
    setDir(next < step ? "back" : "fwd");
    setTried(false);
    setError("");
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const forward = async () => {
    setTried(true);
    if (errors.length) return;
    if (step >= 1) {
      setBusy(true);
      try {
        await persist();
      } catch (err) {
        setError(err instanceof Error ? err.message : "");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    go(step + 1);
  };

  const publish = async () => {
    setTried(true);
    const bad = firstBadStep(draft, ctx);
    if (bad) {
      go(WIZARD_STEPS.indexOf(bad));
      setTried(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const id = await persist();
      await publishPlan(id);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (kind: PlanMedia["kind"], files: FileList | null) => {
    if (!files?.length) return;
    setUploading(kind);
    setError("");
    try {
      const id = planId || (await persist());
      for (const file of Array.from(files)) {
        const res = await uploadPlanMedia(id, kind, file);
        setMedia((cur) => (kind === "cover" ? [...cur.filter((m) => m.kind !== "cover"), ...res.items] : [...cur, ...res.items]));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setUploading("");
    }
  };

  const removeMedia = async (item: PlanMedia) => {
    if (!planId) return;
    try {
      await deletePlanMedia(planId, item.id);
      setMedia((cur) => cur.filter((m) => m.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    }
  };

  const chip = (on: boolean, label: string, onClick: () => void, key: string, disabled = false) => (
    <button key={key} type="button" className={on ? "filter-chip is-on" : "filter-chip"} aria-pressed={on} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
  const text = (label: Copy, key: keyof PlanDraft, props: React.InputHTMLAttributes<HTMLInputElement> = {}, error = String(key)) => (
    <label className="wizard-field">
      <span className="wizard-label">{c(label)}</span>
      <input className="wizard-input" value={String(draft[key] ?? "")} onChange={(e) => set(key, e.target.value as never)} {...props} />
      {show(error)}
    </label>
  );
  const pair = (label: Copy, a: keyof PlanDraft, b: keyof PlanDraft, error: string) => (
    <div className="wizard-field">
      <span className="wizard-label">{c(label)}</span>
      <div className="fit-grid">
        <input className="wizard-input" inputMode="decimal" aria-label={`${c(label)} 1`} value={String(draft[a] ?? "")} onChange={(e) => set(a, e.target.value as never)} />
        <input className="wizard-input" inputMode="decimal" aria-label={`${c(label)} 2`} value={String(draft[b] ?? "")} onChange={(e) => set(b, e.target.value as never)} />
      </div>
      {show(error)}
    </div>
  );
  const choose = (label: Copy, key: "style" | "roof_type" | "foundation_type" | "structure_type" | "finish_level", options: Record<string, Copy>) => (
    <div className="wizard-field">
      <span className="wizard-label">{c(label)}</span>
      <div className="wizard-chips">
        {Object.entries(options).map(([id, copy]) => chip(draft[key] === id, c(copy), () => set(key, draft[key] === id ? "" : id), id))}
      </div>
      {show(key)}
    </div>
  );
  const mediaGrid = (kind: PlanMedia["kind"], label: Copy, accept: string, multiple: boolean) => {
    const items = media.filter((m) => m.kind === kind);
    return (
      <div className="wizard-field">
        <span className="wizard-label">{c(label)}</span>
        <div className="shot-grid">
          {items.map((item) => (
            <div key={item.id} className="shot">
              <img src={item.url} alt="" loading="lazy" />
              <button type="button" className="shot-x" aria-label={c({ sw: "Ondoa", en: "Remove" })} onClick={() => removeMedia(item)}>
                <span>×</span>
              </button>
            </div>
          ))}
          {(multiple || !items.length) ? (
            <button type="button" className="shot" disabled={Boolean(uploading)} onClick={() => inputs.current[kind]?.click()}>
              {uploading === kind ? <JengoLoader size={20} /> : <ImagePlus size={20} aria-hidden />}
              <span className="text-[11px]">{uploading === kind ? c(T.uploading) : c(T.add)}</span>
            </button>
          ) : null}
        </div>
        <input
          ref={(el) => {
            inputs.current[kind] = el;
          }}
          type="file"
          className="hidden"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            upload(kind, e.target.files);
            e.target.value = "";
          }}
        />
        {kind === "cover" ? show("cover") : null}
      </div>
    );
  };

  if (done && planId) {
    return (
      <AuthGate>
        <main className="wizard-page">
          <div className="wizard-success">
            <span className="wizard-check"><Check size={32} /></span>
            <h1 className="font-heading text-4xl">{c(T.published)}</h1>
            <button type="button" className="btn-primary" onClick={() => router.push(`/plans/${planId}`)}>{c(T.view)}</button>
            <button type="button" className="btn-secondary" onClick={() => router.push("/plans/mine")}>{c(T.mine)}</button>
            {me?.profile ? null : (
              <Link href="/designers/me" className="plan-link-btn">{c(T.promote)}</Link>
            )}
          </div>
        </main>
      </AuthGate>
    );
  }

  const preview: Plan | null = plan
    ? {
        ...plan,
        ...(toPayload(draft) as Partial<Plan>),
        cover_url: media.find((m) => m.kind === "cover")?.url || null,
        price_from: Math.min(...draft.packages.map((p) => Number(p.price.replace(/\D/g, "")) || Infinity)),
        packages: plan.packages,
        attributes: plan.attributes,
      }
    : null;
  if (preview && !Number.isFinite(preview.price_from)) preview.price_from = null;
  const allProblems = stepErrors("review", draft, ctx);

  return (
    <AuthGate>
      <main className="wizard-page">
        <ScreenHeader
          compact
          title={c(T.title)}
          note={`${c(T.step, { n: step + 1, m: WIZARD_STEPS.length })} · ${c(STEP_TITLES[current])}`}
          backLabel={c(T.back)}
          step={step + 1}
          steps={WIZARD_STEPS.length}
          onBack={() => (step > 0 ? go(step - 1) : goBack(router))}
        />
        <div className="wizard-body canvas-read">
          <div key={step} className={dir === "back" ? "wizard-pane is-back" : "wizard-pane"}>
            {current === "seller" ? (
              <>
                <p className="wizard-tip">{c(T.sellerHint)}</p>
                <div className="wizard-field">
                  <span className="wizard-label">{c(T.sellerType)}</span>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(SELLER_TYPES).map(([key, label]) => (
                      <button key={key} type="button" className={draft.seller.type === key ? "filter-chip is-on" : "filter-chip"} aria-pressed={draft.seller.type === key} onClick={() => setSeller({ type: draft.seller.type === key ? "" : key })}>
                        {c(label)}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="wizard-field">
                  <span className="wizard-label">{c(T.sellerName)}</span>
                  <input className="wizard-input" value={draft.seller.name} maxLength={80} autoComplete="name" onChange={(e) => setSeller({ name: e.target.value })} />
                </label>
                <div className="wizard-row">
                  <label className="wizard-field">
                    <span className="wizard-label">{c(T.sellerPhone)}</span>
                    <input className="wizard-input" value={draft.seller.phone} inputMode="tel" autoComplete="tel" maxLength={16} onChange={(e) => setSeller({ phone: e.target.value })} />
                  </label>
                  <label className="wizard-field">
                    <span className="wizard-label">{c(T.sellerWhatsapp)}</span>
                    <input className="wizard-input" value={draft.seller.whatsapp} inputMode="tel" maxLength={16} onChange={(e) => setSeller({ whatsapp: e.target.value })} />
                  </label>
                </div>

                <div className="wizard-field">
                  <span className="wizard-label">{c(T.regTitle)}</span>
                  {!me ? (
                    <JengoLoader size={20} />
                  ) : level === "verified" ? (
                    <p className="plan-note-strip is-good"><ShieldCheck size={14} aria-hidden /> {c(VERIFIED_MARK)}</p>
                  ) : level === "declared" ? (
                    <p className="plan-note-strip">{c(T.regPending)}</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {lastReg?.status === "rejected" ? <p className="wizard-tip">{c(T.regRejected)}</p> : null}
                      <div className="flex flex-wrap gap-2" role="group" aria-label={c(T.regBody)}>
                        {["AQRB", "ERB"].map((body) => (
                          <button key={body} type="button" className={reg.body === body ? "filter-chip is-on" : "filter-chip"} aria-pressed={reg.body === body} onClick={() => setReg({ ...reg, body })}>{body}</button>
                        ))}
                      </div>
                      <input className="wizard-input" placeholder={c(T.regNumber)} aria-label={c(T.regNumber)} value={reg.number} maxLength={40} onChange={(e) => setReg({ ...reg, number: e.target.value })} />
                      <label className="wizard-field" style={{ marginTop: 0 }}>
                        <span className="wizard-label">{c(T.regExpiry)}</span>
                        <input className="wizard-input" type="date" value={reg.expires_on} onChange={(e) => setReg({ ...reg, expires_on: e.target.value })} />
                      </label>
                      <button type="button" className="btn-secondary w-full py-3" disabled={regBusy || reg.number.trim().length < 2 || !reg.expires_on} onClick={saveRegistration}>
                        {regBusy ? <JengoLoader size={18} /> : c(T.regSave)}
                      </button>
                      {regError ? <span className="wizard-error">{regError}</span> : null}
                    </div>
                  )}
                </div>

                <div className="wizard-field">
                  <span className="wizard-label">{c(T.readiness)}</span>
                  <div className="plan-readiness">
                    {Object.entries(READINESS).map(([key, value]) => {
                      const readiness = key as PlanDraft["readiness"];
                      const locked = !readinessAllowed(readiness, level);
                      const on = draft.readiness === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={on ? "wizard-cat is-on" : "wizard-cat"}
                          aria-pressed={on}
                          aria-disabled={locked || undefined}
                          disabled={locked}
                          onClick={() => set("readiness", readiness)}
                        >
                          <span className="wizard-cat-name">{c(value.label)}</span>
                          <span className="wizard-cat-hint">{c(value.note)}</span>
                          {locked ? (
                            <span className="wizard-cat-hint plan-lock-note">{c(PLAN_READINESS_RULES[readiness] === "declared" ? T.lockDeveloped : T.lockSigned)}</span>
                          ) : null}
                          {on ? <Check className="wizard-cat-mark" size={16} /> : null}
                        </button>
                      );
                    })}
                  </div>
                  {draft.readiness === "concept" ? <p className="plan-concept">{c(CONCEPT_LABEL)}</p> : null}
                  {draft.readiness === "developed_design" && level !== "verified" ? <p className="wizard-tip">{c(T.regPending)}</p> : null}
                  {show("readiness_unverified")}
                </div>
                <button
                  type="button"
                  className="plan-link-btn mt-2"
                  onClick={() => {
                    if (!readinessAllowed(draft.readiness, level)) set("readiness", "concept");
                    go(1);
                  }}
                >
                  {c(T.skip)}
                </button>
                <LegalNotes only={["permit", "signatures", "general"]} compact />
              </>
            ) : null}

            {current === "details" ? (
              <>
                {text(T.name, "title", { maxLength: 90 })}
                <label className="wizard-field">
                  <span className="wizard-label">{c(T.description)}</span>
                  <textarea className="wizard-input" rows={4} maxLength={3000} value={draft.description} onChange={(e) => set("description", e.target.value)} />
                  {show("description")}
                </label>
                {choose(T.style, "style", STYLES)}
                <div className="wizard-row">
                  {text(T.floors, "floors", { inputMode: "numeric" })}
                  {text(T.bedrooms, "bedrooms", { inputMode: "numeric" })}
                </div>
                <div className="wizard-row">
                  {text(T.bathrooms, "bathrooms", { inputMode: "numeric" })}
                  {text(T.toilets, "toilets", { inputMode: "numeric" })}
                </div>
                <div className="wizard-toggle">
                  <span>{c(T.staff)}</span>
                  <button type="button" className={draft.staff_quarters ? "wizard-switch is-on" : "wizard-switch"} aria-pressed={draft.staff_quarters} aria-label={c(T.staff)} onClick={() => set("staff_quarters", !draft.staff_quarters)}><i /></button>
                </div>
                {text(T.area, "built_area_m2", { inputMode: "decimal" })}
                {pair(T.footprint, "footprint_w", "footprint_d", "footprint")}
                {pair(T.minPlot, "min_plot_w", "min_plot_d", "")}
                {choose(T.roof, "roof_type", ROOFS)}
                {choose(T.foundation, "foundation_type", FOUNDATIONS)}
                {choose(T.structure, "structure_type", STRUCTURES)}
                {text(T.ceiling, "ceiling_height", { inputMode: "decimal" })}
                {text(T.features, "features", { maxLength: 400 })}
                <div className="plan-section">
                  {pair(T.cost, "cost_low", "cost_high", "cost")}
                  <p className="plan-estimate-label">{c(ESTIMATE_LABEL)}</p>
                  {choose(T.finish, "finish_level", FINISHES)}
                  <label className="wizard-field">
                    <span className="wizard-label">{c(T.assumptions)}</span>
                    <textarea className="wizard-input" rows={2} maxLength={600} value={draft.cost_assumptions} onChange={(e) => set("cost_assumptions", e.target.value)} />
                  </label>
                  <LegalNotes only={["estimate"]} compact />
                </div>
              </>
            ) : null}

            {current === "media" ? (
              <>
                {mediaGrid("cover", T.cover, "image/jpeg,image/png,image/webp", false)}
                {mediaGrid("gallery", T.gallery, "image/jpeg,image/png,image/webp", true)}
                {mediaGrid("preview", T.previews, "application/pdf,image/jpeg,image/png,image/webp", true)}
                <p className="wizard-tip">{c(T.previewNote)}</p>
                <DeliverableFiles planId={planId} ensurePlan={persist} />
              </>
            ) : null}

            {current === "packages" ? (
              <>
                <div className="wizard-field">
                  <span className="wizard-label">{c(UI.included)}</span>
                  <div className="wizard-chips">
                    {Object.entries(INCLUDED).map(([key, label]) =>
                      chip(Boolean(draft.included[key]), c(label), () => set("included", { ...draft.included, [key]: !draft.included[key] }), key),
                    )}
                  </div>
                  {show("included")}
                </div>
                <div className="wizard-field">
                  <span className="wizard-label">{c(T.formats)}</span>
                  <div className="wizard-chips">
                    {Object.entries(FORMATS).map(([key, label]) =>
                      chip(draft.formats.includes(key), c(label), () => set("formats", draft.formats.includes(key) ? draft.formats.filter((f) => f !== key) : [...draft.formats, key]), key),
                    )}
                  </div>
                </div>
                <div className="wizard-field">
                  <span className="wizard-label">{c(T.sheet)}</span>
                  <div className="wizard-chips">
                    {["A0", "A1", "A2", "A3", "A4"].map((size) => chip(draft.sheet_size === size, size, () => set("sheet_size", draft.sheet_size === size ? "" : size), size))}
                  </div>
                </div>
                {text(T.scale, "scale", { maxLength: 20 })}

                {draft.packages.map((pkg, index) => {
                  const update = (patch: Partial<typeof pkg>) => set("packages", draft.packages.map((p, i) => (i === index ? { ...p, ...patch } : p)));
                  return (
                    <div key={index} className="plan-section plan-package-edit">
                      <div className="flex items-center justify-between">
                        <p className="plan-h2">{c(UI.packages)} {index + 1}</p>
                        {draft.packages.length > 1 ? (
                          <button type="button" className="soft-icon-btn" aria-label={c({ sw: "Ondoa", en: "Remove" })} onClick={() => set("packages", draft.packages.filter((_, i) => i !== index))}>
                            <Trash2 size={16} />
                          </button>
                        ) : null}
                      </div>
                      <label className="wizard-field">
                        <span className="wizard-label">{c(T.pkgName)}</span>
                        <input className="wizard-input" maxLength={60} value={pkg.name} onChange={(e) => update({ name: e.target.value })} />
                      </label>
                      <label className="wizard-field">
                        <span className="wizard-label">{c(T.price)}</span>
                        <input className="wizard-input" inputMode="numeric" value={pkg.price} onChange={(e) => update({ price: e.target.value })} />
                      </label>
                      <div className="wizard-field">
                        <span className="wizard-label">{c(T.license)}</span>
                        <div className="wizard-chips">
                          {Object.entries(LICENSES).map(([key, value]) => chip(pkg.license === key, c(value.label), () => update({ license: key as typeof pkg.license }), key))}
                        </div>
                        {pkg.license ? <span className="wizard-hint">{c(LICENSES[pkg.license].note)}</span> : null}
                      </div>
                      <div className="wizard-chips mt-2">
                        {Object.entries(FORMATS).map(([key, label]) =>
                          chip(pkg.formats.includes(key), c(label), () => update({ formats: pkg.formats.includes(key) ? pkg.formats.filter((f) => f !== key) : [...pkg.formats, key] }), key),
                        )}
                      </div>
                      <div className="wizard-row">
                        <label className="wizard-field">
                          <span className="wizard-label">{c(T.revisions)}</span>
                          <input className="wizard-input" inputMode="numeric" value={pkg.revisions} onChange={(e) => update({ revisions: e.target.value })} />
                        </label>
                        <label className="wizard-field">
                          <span className="wizard-label">{c(T.delivery)}</span>
                          <input className="wizard-input" inputMode="numeric" value={pkg.delivery_days} onChange={(e) => update({ delivery_days: e.target.value })} />
                        </label>
                      </div>
                      <div className="wizard-toggle">
                        <span>{c(T.modifications)}</span>
                        <button type="button" className={pkg.modifications ? "wizard-switch is-on" : "wizard-switch"} aria-pressed={pkg.modifications} aria-label={c(T.modifications)} onClick={() => update({ modifications: !pkg.modifications })}><i /></button>
                      </div>
                    </div>
                  );
                })}
                {tried && errors.some((e) => e.startsWith("packages")) ? <span className="wizard-error">{errorText(errors.find((e) => e.startsWith("packages"))!, c)}</span> : null}
                {draft.packages.length < 6 ? (
                  <button type="button" className="btn-secondary w-full py-3 mt-3" onClick={() => set("packages", [...draft.packages, emptyPackage()])}>
                    <Plus size={16} aria-hidden /> {c(T.addPkg)}
                  </button>
                ) : null}

                <div className="plan-section">
                  <p className="plan-h2">{c(T.services)}</p>
                  {(["adaptation", "modification"] as const).map((key) => {
                    const svc = draft.services[key];
                    const update = (patch: Partial<typeof svc>) => set("services", { ...draft.services, [key]: { ...svc, ...patch } });
                    return (
                      <div key={key}>
                        <div className="wizard-toggle">
                          <span>{c(key === "adaptation" ? UI.adaptation : UI.modification)}</span>
                          <button type="button" className={svc.offered ? "wizard-switch is-on" : "wizard-switch"} aria-pressed={svc.offered} aria-label={c(key === "adaptation" ? UI.adaptation : UI.modification)} onClick={() => update({ offered: !svc.offered })}><i /></button>
                        </div>
                        {svc.offered ? (
                          <div className="plan-inline mt-2">
                            <input className="wizard-input" inputMode="numeric" placeholder={c(T.priceFrom)} disabled={svc.quote} value={svc.price_from} onChange={(e) => update({ price_from: e.target.value })} />
                            {chip(svc.quote, c(T.onQuote), () => update({ quote: !svc.quote }), "quote")}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {SIGNED.has(draft.readiness) ? (
                  <div className="plan-section">
                    <p className="plan-h2">{c(T.signers)}</p>
                    {([
                      ["architect_name", T.archName],
                      ["architect_aqrb", T.archNo],
                      ["engineer_name", T.engName],
                      ["engineer_erb", T.engNo],
                      ["surveyor_name", T.survName],
                      ["surveyor_reg", T.survNo],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="wizard-field">
                        <span className="wizard-label">{c(label)}</span>
                        <input className="wizard-input" maxLength={120} value={draft.signers[key]} onChange={(e) => set("signers", { ...draft.signers, [key]: e.target.value })} />
                      </label>
                    ))}
                    <label className="wizard-field">
                      <span className="wizard-label">{c(T.archValid)}</span>
                      <input className="wizard-input" type="date" value={draft.signers.architect_valid_until} onChange={(e) => set("signers", { ...draft.signers, architect_valid_until: e.target.value })} />
                    </label>
                    {tried && errors.some((e) => e.startsWith("signers")) ? <span className="wizard-error">{errorText(errors.find((e) => e.startsWith("signers"))!, c)}</span> : null}
                    <LegalNotes only={["signatures"]} compact />
                  </div>
                ) : null}
              </>
            ) : null}

            {current === "declarations" ? (
              <>
                {([
                  ["author", T.author],
                  ["not_copied", T.notCopied],
                  ["no_third_party", T.noThird],
                  ["terms", T.terms],
                ] as const).map(([key, label]) => (
                  <label key={key} className="plan-declare">
                    <input type="checkbox" checked={draft.declarations[key]} onChange={(e) => set("declarations", { ...draft.declarations, [key]: e.target.checked })} />
                    <span>{c(label)}</span>
                  </label>
                ))}
                {tried && errors.length ? <span className="wizard-error">{errorText(errors[0], c)}</span> : null}
                <label className="wizard-field">
                  <span className="wizard-label">{c(T.cosota)}</span>
                  <input className="wizard-input" maxLength={40} value={draft.declarations.copyright_reg} onChange={(e) => set("declarations", { ...draft.declarations, copyright_reg: e.target.value })} />
                </label>
                <LegalNotes only={["copyright", "general"]} compact />
              </>
            ) : null}

            {current === "review" ? (
              <>
                {preview ? (
                  <div className="plan-review-card">
                    <PlanCard plan={preview} />
                  </div>
                ) : null}
                {draft.readiness === "concept" ? <p className="plan-concept">{c(CONCEPT_LABEL)}</p> : null}
                {allProblems.length ? (
                  <div className="wizard-tip">
                    <p>{c(T.missing)}</p>
                    <ul className="plan-problems">
                      {Array.from(new Set(allProblems.map((key) => errorText(key, c)))).map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </div>
                ) : (
                  <p className="plan-note-strip is-good"><Check size={14} aria-hidden /> {c(T.ready)}</p>
                )}
                <LegalNotes />
              </>
            ) : null}
            {error ? <p className="wizard-error" style={{ marginTop: 10 }}>{error}</p> : null}
          </div>
        </div>
        <div className="wizard-actions keyboard-dock" style={{ bottom: "var(--keyboard-inset, 0px)" }}>
          {step > 0 ? <button type="button" className="btn-secondary" onClick={() => go(step - 1)}>{c(T.back)}</button> : null}
          {current !== "review" ? (
            <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={busy} onClick={forward}>
              {busy ? <JengoLoader size={18} /> : null}
              {busy ? c(T.saving) : c(T.next)}
            </button>
          ) : (
            <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={busy} onClick={publish}>
              {busy ? <JengoLoader size={18} /> : null}
              {c(T.publish)}
            </button>
          )}
        </div>
      </main>
    </AuthGate>
  );
}
