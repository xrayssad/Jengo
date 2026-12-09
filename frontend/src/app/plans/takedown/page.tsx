"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import ScreenHeader from "@/components/ScreenHeader";
import LegalNotes from "@/components/plans/LegalNotes";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { sendTakedown } from "@/lib/plans/api";
import { UI } from "@/lib/plans/copy";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

const T = {
  intro: {
    sw: "Kama ramani iliyo Jengo inakiuka hakimiliki yako, tutumie taarifa hii. Tutaikagua, tunaweza kuisimamisha wakati wa ukaguzi, na tutamjulisha muuzaji.",
    en: "If a plan on Jengo infringes your copyright, send us this notice. We review it, may pause the plan while we check, and tell the seller.",
  },
  policy: { sw: "Sera", en: "Policy" },
  steps: [
    { sw: "Tunapokea taarifa na kuthibitisha kuwa imekamilika.", en: "We receive the notice and check it is complete." },
    { sw: "Tunaweza kusimamisha ramani wakati wa ukaguzi.", en: "We may pause the plan while we review." },
    { sw: "Muuzaji anapewa nafasi ya kujibu.", en: "The seller is given a chance to respond." },
    { sw: "Ramani inarudishwa au kuondolewa. Wakiukaji wa mara kwa mara wanafungiwa.", en: "The plan is restored or removed. Repeat infringers are suspended." },
  ],
  name: { sw: "Jina lako kamili", en: "Your full name" },
  contact: { sw: "Barua pepe au simu", en: "Email or phone" },
  plan: { sw: "Kiungo au namba ya ramani", en: "Plan link or code" },
  work: { sw: "Eleza kazi yako ya asili na ilipochapishwa", en: "Describe your original work and where it was published" },
  goodFaith: { sw: "Ninaamini kwa nia njema kuwa matumizi haya hayajaruhusiwa na mmiliki wa hakimiliki.", en: "I believe in good faith that this use is not authorised by the copyright owner." },
  accurate: { sw: "Taarifa hii ni sahihi na mimi ni mmiliki au nimeruhusiwa kumwakilisha.", en: "This notice is accurate and I am the owner or authorised to act for the owner." },
  send: { sw: "Tuma taarifa", en: "Send notice" },
  sent: { sw: "Taarifa imepokelewa. Timu ya Jengo itawasiliana nawe.", en: "Notice received. The Jengo team will contact you." },
};

export default function TakedownPage() {
  const router = useRouter();
  const { c } = usePlansCopy();
  const [form, setForm] = useState({ claimant_name: "", contact: "", plan_ref: "", original_work: "", good_faith: false, accurate: false });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const ok = form.claimant_name.trim().length >= 3 && form.contact.trim().length >= 5 && form.plan_ref.trim().length >= 3 && form.original_work.trim().length >= 10 && form.good_faith && form.accurate;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await sendTakedown(form);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="wizard-page">
      <ScreenHeader compact title={c(UI.takedown)} backLabel="Back" onBack={() => goBack(router)} />
      <div className="wizard-body canvas-read">
        <p className="plan-text">{c(T.intro)}</p>
        <section className="plan-section">
          <h2 className="plan-h2">{c(T.policy)}</h2>
          <ol className="plan-steps-list">
            {T.steps.map((step) => <li key={step.en}>{c(step)}</li>)}
          </ol>
          <LegalNotes only={["copyright", "general"]} compact />
        </section>
        {done ? (
          <p className="plan-note-strip is-good"><Check size={14} aria-hidden /> {c(T.sent)}</p>
        ) : (
          <div className="plan-form">
            {(["claimant_name", "contact", "plan_ref"] as const).map((key) => (
              <label key={key} className="wizard-field">
                <span className="wizard-label">{c(key === "claimant_name" ? T.name : key === "contact" ? T.contact : T.plan)}</span>
                <input className="wizard-input" maxLength={key === "plan_ref" ? 200 : 120} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </label>
            ))}
            <label className="wizard-field">
              <span className="wizard-label">{c(T.work)}</span>
              <textarea className="wizard-input" rows={4} maxLength={1000} value={form.original_work} onChange={(e) => setForm({ ...form, original_work: e.target.value })} />
            </label>
            <label className="plan-declare">
              <input type="checkbox" checked={form.good_faith} onChange={(e) => setForm({ ...form, good_faith: e.target.checked })} />
              <span>{c(T.goodFaith)}</span>
            </label>
            <label className="plan-declare">
              <input type="checkbox" checked={form.accurate} onChange={(e) => setForm({ ...form, accurate: e.target.checked })} />
              <span>{c(T.accurate)}</span>
            </label>
            {error ? <p className="wizard-error">{error}</p> : null}
            <button type="button" className="btn-primary w-full py-3" disabled={!ok || busy} onClick={submit}>{c(T.send)}</button>
          </div>
        )}
      </div>
    </main>
  );
}
