"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, ShieldCheck, Trash2 } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import JengoLoader from "@/components/JengoLoader";
import ScreenHeader from "@/components/ScreenHeader";
import LegalNotes from "@/components/plans/LegalNotes";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { fetchMyDesigner, saveMyDesigner, submitRegistration, uploadDesignerImage, type MyDesigner, type PortfolioItem } from "@/lib/plans/api";
import { REGIONS, SELLER_TYPES, SERVICES, VERIFIED_MARK } from "@/lib/plans/copy";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

const TEXT = {
  title: { sw: "Wasifu wa mbunifu", en: "Designer profile" },
  note: { sw: "Jitangaze ili wateja wakupate", en: "Advertise your services to buyers" },
  type: { sw: "Wewe ni nani?", en: "What kind of designer are you?" },
  name: { sw: "Jina lako", en: "Your name" },
  firm: { sw: "Jina la kampuni (si lazima)", en: "Firm name (optional)" },
  bio: { sw: "Kuhusu wewe", en: "About you" },
  logo: { sw: "Picha au nembo", en: "Photo or logo" },
  regions: { sw: "Mikoa unayohudumia", en: "Regions you serve" },
  services: { sw: "Huduma", en: "Services" },
  languages: { sw: "Lugha", en: "Languages" },
  priceFrom: { sw: "Bei kuanzia (TSh)", en: "Prices from (TSh)" },
  turnaround: { sw: "Muda wa kazi (siku)", en: "Turnaround (days)" },
  phone: { sw: "Simu", en: "Phone" },
  whatsapp: { sw: "WhatsApp", en: "WhatsApp" },
  portfolio: { sw: "Kazi za awali", en: "Portfolio" },
  addImage: { sw: "Ongeza picha", en: "Add picture" },
  caption: { sw: "Maelezo", en: "Caption" },
  year: { sw: "Mwaka", en: "Year" },
  built: { sw: "Imejengwa", en: "Built" },
  save: { sw: "Hifadhi wasifu", en: "Save profile" },
  saved: { sw: "Wasifu umehifadhiwa", en: "Profile saved" },
  reg: { sw: "Usajili wa kitaaluma", en: "Professional registration" },
  regNote: {
    sw: "Si lazima, lakini unahitajika kuuza ramani zilizosainiwa. Jengo hukagua kwa mkono; alama ya Imehakikiwa hutolewa na admin tu.",
    en: "Optional, but needed to sell signed plans. Jengo checks it by hand; only an admin can grant the Verified mark.",
  },
  body: { sw: "Bodi", en: "Body" },
  bodyOther: { sw: "Jina la bodi", en: "Body name" },
  otherBody: { sw: "Nyingine", en: "Other" },
  number: { sw: "Namba ya usajili", en: "Registration number" },
  holder: { sw: "Jina kwenye cheti", en: "Name on certificate" },
  expiry: { sw: "Tarehe ya kuisha", en: "Expiry date" },
  doc: { sw: "Cheti (PDF au picha, faragha)", en: "Certificate (PDF or image, kept private)" },
  submit: { sw: "Tuma kwa ukaguzi", en: "Submit for review" },
  status: { sw: "Hali", en: "Status" },
  none: { sw: "Hakuna", en: "None" },
  pending: { sw: "Inasubiri", en: "Pending" },
  verified: { sw: "Imehakikiwa", en: "Verified" },
  rejected: { sw: "Imekataliwa", en: "Rejected" },
  expired: { sw: "Imeisha muda", en: "Expired" },
  next: { sw: "Sasa weka ramani", en: "Now add a plan" },
  profileFirst: { sw: "Hifadhi wasifu kwanza", en: "Save your profile first" },
  sw: { sw: "Kiswahili", en: "Swahili" },
  en: { sw: "Kiingereza", en: "English" },
};

type Form = {
  seller_type: string;
  display_name: string;
  firm_name: string;
  bio: string;
  logo_url: string;
  regions: string[];
  services: string[];
  languages: string[];
  price_from: string;
  turnaround_days: string;
  phone: string;
  whatsapp: string;
  portfolio: PortfolioItem[];
};

const EMPTY: Form = {
  seller_type: "",
  display_name: "",
  firm_name: "",
  bio: "",
  logo_url: "",
  regions: [],
  services: [],
  languages: ["sw"],
  price_from: "",
  turnaround_days: "",
  phone: "",
  whatsapp: "",
  portfolio: [],
};

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function DesignerMePage() {
  const router = useRouter();
  const { c } = usePlansCopy();
  const [me, setMe] = useState<MyDesigner | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [reg, setReg] = useState({ body: "AQRB", body_other: "", number: "", holder_name: "", expires_on: "" });
  const [regFile, setRegFile] = useState<File | null>(null);
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);
  const portfolioInput = useRef<HTMLInputElement>(null);

  const load = () =>
    fetchMyDesigner()
      .then((res) => {
        setMe(res);
        const p = res.profile;
        if (p) {
          setForm({
            seller_type: p.seller_type,
            display_name: p.name,
            firm_name: p.firm_name,
            bio: p.bio,
            logo_url: p.logo_url,
            regions: p.regions,
            services: p.services,
            languages: p.languages,
            price_from: p.price_from ? String(p.price_from) : "",
            turnaround_days: p.turnaround_days ? String(p.turnaround_days) : "",
            phone: p.phone,
            whatsapp: p.whatsapp,
            portfolio: p.portfolio,
          });
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : ""));

  useEffect(() => {
    load();
  }, []);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((cur) => ({ ...cur, [key]: value }));

  const save = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const res = await saveMyDesigner({
        ...form,
        price_from: form.price_from ? Number(form.price_from.replace(/\D/g, "")) : null,
        turnaround_days: form.turnaround_days ? Number(form.turnaround_days) : null,
      });
      setMe(res);
      setNote(c(TEXT.saved));
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File | undefined, apply: (url: string) => void) => {
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadDesignerImage(file);
      apply(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const sendRegistration = async () => {
    if (!regFile) return;
    setRegBusy(true);
    setRegError("");
    try {
      await submitRegistration(reg, regFile);
      setRegFile(null);
      await load();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "");
    } finally {
      setRegBusy(false);
    }
  };

  const chip = (on: boolean, label: string, onClick: () => void, key: string) => (
    <button key={key} type="button" className={on ? "filter-chip is-on" : "filter-chip"} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );
  const input = (label: { sw: string; en: string }, key: keyof Form, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="wizard-field">
      <span className="wizard-label">{c(label)}</span>
      <input className="wizard-input" value={String(form[key] ?? "")} onChange={(e) => set(key, e.target.value as never)} {...props} />
    </label>
  );
  const pending = me?.registrations.some((r) => r.status === "pending");
  const valid = form.seller_type && form.display_name.trim().length >= 2;

  return (
    <AuthGate>
      <main className="wizard-page">
        <ScreenHeader compact title={c(TEXT.title)} note={c(TEXT.note)} backLabel="Back" onBack={() => goBack(router)} />
        <div className="wizard-body canvas-read">
          {me?.verified ? (
            <p className="plan-note-strip is-good"><ShieldCheck size={14} aria-hidden /> {c(VERIFIED_MARK)}</p>
          ) : null}
          <div className="wizard-field">
            <span className="wizard-label">{c(TEXT.type)}</span>
            <div className="wizard-chips">
              {Object.entries(SELLER_TYPES).map(([key, label]) => chip(form.seller_type === key, c(label), () => set("seller_type", key), key))}
            </div>
          </div>
          {input(TEXT.name, "display_name", { maxLength: 80 })}
          {input(TEXT.firm, "firm_name", { maxLength: 80 })}
          <label className="wizard-field">
            <span className="wizard-label">{c(TEXT.bio)}</span>
            <textarea className="wizard-input" rows={4} maxLength={1200} value={form.bio} onChange={(e) => set("bio", e.target.value)} />
          </label>
          <div className="wizard-field">
            <span className="wizard-label">{c(TEXT.logo)}</span>
            <div className="plan-inline">
              <span className="plan-avatar is-lg" aria-hidden>{form.logo_url ? <img src={form.logo_url} alt="" /> : (form.display_name || "?").slice(0, 1)}</span>
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={() => logoInput.current?.click()}>
                <ImagePlus size={16} aria-hidden /> {c(TEXT.logo)}
              </button>
              <input ref={logoInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0], (url) => set("logo_url", url))} />
            </div>
          </div>
          <div className="wizard-field">
            <span className="wizard-label">{c(TEXT.services)}</span>
            <div className="wizard-chips">
              {Object.entries(SERVICES).map(([key, label]) => chip(form.services.includes(key), c(label), () => set("services", toggle(form.services, key)), key))}
            </div>
          </div>
          <div className="wizard-field">
            <span className="wizard-label">{c(TEXT.regions)}</span>
            <div className="wizard-chips">
              {REGIONS.map((name) => chip(form.regions.includes(name), name, () => set("regions", toggle(form.regions, name)), name))}
            </div>
          </div>
          <div className="wizard-field">
            <span className="wizard-label">{c(TEXT.languages)}</span>
            <div className="wizard-chips">
              {(["sw", "en"] as const).map((key) => chip(form.languages.includes(key), c(TEXT[key]), () => set("languages", toggle(form.languages, key)), key))}
            </div>
          </div>
          <div className="wizard-row">
            {input(TEXT.priceFrom, "price_from", { inputMode: "numeric" })}
            {input(TEXT.turnaround, "turnaround_days", { inputMode: "numeric" })}
          </div>
          <div className="wizard-row">
            {input(TEXT.phone, "phone", { inputMode: "tel", autoComplete: "tel" })}
            {input(TEXT.whatsapp, "whatsapp", { inputMode: "tel" })}
          </div>

          <div className="wizard-field">
            <span className="wizard-label">{c(TEXT.portfolio)}</span>
            {form.portfolio.map((item, index) => (
              <div key={item.url} className="plan-portfolio-edit">
                <img src={item.url} alt="" loading="lazy" />
                <div className="min-w-0 flex-1 space-y-2">
                  <input className="wizard-input" placeholder={c(TEXT.caption)} value={item.caption} maxLength={120} onChange={(e) => set("portfolio", form.portfolio.map((p, i) => (i === index ? { ...p, caption: e.target.value } : p)))} />
                  <div className="plan-inline">
                    <input className="wizard-input" placeholder={c(TEXT.year)} inputMode="numeric" value={item.year ?? ""} onChange={(e) => set("portfolio", form.portfolio.map((p, i) => (i === index ? { ...p, year: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null } : p)))} />
                    {chip(item.built, c(TEXT.built), () => set("portfolio", form.portfolio.map((p, i) => (i === index ? { ...p, built: !p.built } : p))), "built")}
                    <button type="button" className="soft-icon-btn" aria-label={c({ sw: "Ondoa", en: "Remove" })} onClick={() => set("portfolio", form.portfolio.filter((_, i) => i !== index))}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <button type="button" className="btn-secondary px-4 py-2 text-sm self-start" disabled={busy} onClick={() => portfolioInput.current?.click()}>
              <Plus size={16} aria-hidden /> {c(TEXT.addImage)}
            </button>
            <input
              ref={portfolioInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => upload(e.target.files?.[0], (url) => set("portfolio", [...form.portfolio, { url, caption: "", region: "", year: null, built: false }]))}
            />
          </div>

          {error ? <p className="wizard-error">{error}</p> : null}
          {note ? <p className="plan-note-strip is-good">{note}</p> : null}

          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.reg)}</h2>
            <p className="plan-fine">{c(TEXT.regNote)}</p>
            {me?.registrations.length ? (
              <ul className="plan-reg-list">
                {me.registrations.map((r) => (
                  <li key={r.id}>
                    <strong>{r.body === "OTHER" ? r.body_other : r.body} · {r.number}</strong>
                    <span className={`plan-badge is-${r.status}`}>{c(TEXT[r.status as "pending" | "verified" | "rejected" | "expired" | "none"])}</span>
                    {r.reviewer_note ? <span className="plan-fine block">{r.reviewer_note}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {!me?.profile ? (
              <p className="plan-fine">{c(TEXT.profileFirst)}</p>
            ) : pending ? null : (
              <div className="plan-form">
                <div className="wizard-chips">
                  {["AQRB", "ERB", "OTHER"].map((body) => chip(reg.body === body, body === "OTHER" ? c(TEXT.otherBody) : body, () => setReg({ ...reg, body }), body))}
                </div>
                {reg.body === "OTHER" ? (
                  <input className="wizard-input" placeholder={c(TEXT.bodyOther)} value={reg.body_other} onChange={(e) => setReg({ ...reg, body_other: e.target.value })} />
                ) : null}
                <input className="wizard-input" placeholder={c(TEXT.number)} value={reg.number} maxLength={40} onChange={(e) => setReg({ ...reg, number: e.target.value })} />
                <input className="wizard-input" placeholder={c(TEXT.holder)} value={reg.holder_name} maxLength={120} onChange={(e) => setReg({ ...reg, holder_name: e.target.value })} />
                <label className="wizard-field">
                  <span className="wizard-label">{c(TEXT.expiry)}</span>
                  <input className="wizard-input" type="date" value={reg.expires_on} onChange={(e) => setReg({ ...reg, expires_on: e.target.value })} />
                </label>
                <label className="wizard-field">
                  <span className="wizard-label">{c(TEXT.doc)}</span>
                  <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setRegFile(e.target.files?.[0] || null)} />
                </label>
                {regError ? <p className="wizard-error">{regError}</p> : null}
                <button type="button" className="btn-secondary w-full py-3" disabled={!regFile || !reg.number || !reg.expires_on || regBusy} onClick={sendRegistration}>
                  {regBusy ? <JengoLoader size={16} /> : null} {c(TEXT.submit)}
                </button>
              </div>
            )}
          </section>
          <LegalNotes only={["general"]} compact />
          {me?.profile ? (
            <Link href="/plans/new" className="btn-secondary flex items-center justify-center w-full py-3 text-sm mt-4">{c(TEXT.next)}</Link>
          ) : null}
        </div>
        <div className="wizard-actions keyboard-dock" style={{ bottom: "var(--keyboard-inset, 0px)" }}>
          <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={!valid || busy} onClick={save}>
            {busy ? <JengoLoader size={18} /> : null}
            {c(TEXT.save)}
          </button>
        </div>
      </main>
    </AuthGate>
  );
}
