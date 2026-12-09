"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bookmark, BookmarkCheck, Clock, MapPin, MessageCircle, PencilRuler, Phone, Share2, ShieldCheck } from "lucide-react";
import { DetailSkeleton } from "@/components/Skeletons";
import VerifiedBadge from "@/components/VerifiedBadge";
import PlanCard from "@/components/plans/PlanCard";
import ReportSheet from "@/components/plans/ReportSheet";
import ReviewList from "@/components/plans/ReviewList";
import { RatingLine } from "@/components/plans/Stars";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice, getToken, phoneTelHref, phoneWaHref, redirectToLogin } from "@/lib/api";
import { fetchDesigner, saveDesigner, type Designer } from "@/lib/plans/api";
import { EXTRA, SELLER_TYPES, SERVICES, UI, VERIFIED_MARK } from "@/lib/plans/copy";
import { whatsappShare } from "@/lib/plans/orders";
import "@/components/plans/plans.css";

const TEXT = {
  gone: { sw: "Mbunifu huyu hapatikani", en: "This designer is not available" },
  about: { sw: "Kuhusu", en: "About" },
  services: { sw: "Huduma", en: "Services" },
  regions: { sw: "Mikoa", en: "Regions served" },
  languages: { sw: "Lugha", en: "Languages" },
  turnaround: { sw: "Muda wa kazi: siku {n}", en: "Turnaround: {n} days" },
  registration: { sw: "Usajili", en: "Registration" },
  pending: { sw: "Usajili unasubiri ukaguzi", en: "Registration under review" },
  expired: { sw: "Usajili umeisha muda", en: "Registration expired" },
  until: { sw: "hadi {d}", en: "until {d}" },
  portfolio: { sw: "Kazi za awali", en: "Portfolio" },
  built: { sw: "Imejengwa", en: "Built" },
  concept: { sw: "Wazo", en: "Concept" },
  plans: { sw: "Ramani zake", en: "Plans" },
  ask: { sw: "Omba ramani maalum kwake", en: "Ask for a custom plan" },
  sw: { sw: "Kiswahili", en: "Swahili" },
  en: { sw: "Kiingereza", en: "English" },
};

export default function DesignerClient({ id }: { id: string }) {
  const router = useRouter();
  const { c } = usePlansCopy();
  const [designer, setDesigner] = useState<Designer | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stop = false;
    fetchDesigner(id)
      .then((res) => {
        if (!stop) setDesigner(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!stop) setLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [id]);

  const [savedFlip, setSavedFlip] = useState<boolean | null>(null);
  const saved = savedFlip ?? Boolean(designer?.saved);
  const toggleSave = async () => {
    if (!getToken()) {
      redirectToLogin();
      return;
    }
    if (!designer) return;
    const next = !saved;
    setSavedFlip(next);
    try {
      await saveDesigner(designer.id, next);
    } catch {
      setSavedFlip(!next);
    }
  };

  const back = () => (window.history.length > 1 ? router.back() : router.push("/designers"));

  if (loading) return <main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }}><DetailSkeleton /></main>;
  if (!designer) {
    return (
      <main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }}>
        <div className="text-center py-16 px-5">
          <p className="text-lg font-semibold mb-2">{c(TEXT.gone)}</p>
          <Link href="/designers" className="btn-primary inline-flex px-5 py-3 text-sm">{c(UI.designers)}</Link>
        </div>
      </main>
    );
  }
  const reg = designer.registration;
  const response = designer.response === "within_hour" ? c(UI.responseHour) : designer.response === "within_day" ? c(UI.responseDay) : "";
  return (
    <main className="min-h-screen pb-28" style={{ backgroundColor: "var(--bg)" }}>
      <header className="topbar">
        <div className="canvas flex items-center gap-3 px-4">
          <button type="button" onClick={back} className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="currentColor" />
          </button>
          <h1 className="page-title flex-1 min-w-0 truncate">{designer.firm_name || designer.name}</h1>
          <button type="button" className="soft-icon-btn shrink-0" aria-label={c(saved ? EXTRA.savedDesigner : EXTRA.saveDesigner)} aria-pressed={saved} onClick={toggleSave}>
            {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
          </button>
        </div>
      </header>
      <div className="canvas-read px-4 pt-4 plan-body">
        <div className="plan-profile-head">
          <span className="plan-avatar is-lg" aria-hidden>
            {designer.logo_url ? <img src={designer.logo_url} alt="" /> : (designer.name || "?").slice(0, 1)}
          </span>
          <div className="min-w-0">
            <p className="plan-seller-name is-lg">
              <span>{designer.name}</span>
              {designer.blue_tick ? <VerifiedBadge size="md" /> : null}
            </p>
            {designer.firm_name ? <p className="plan-fine">{designer.firm_name}</p> : null}
            <p className="plan-fine">{c(SELLER_TYPES[designer.seller_type])}</p>
            <RatingLine rating={designer.rating} />
            <p className="plan-inline mt-1">
              {designer.verified ? <span className="plan-badge is-verified"><ShieldCheck size={12} aria-hidden />{c(VERIFIED_MARK)}</span> : null}
              {response ? <span className="plan-badge"><Clock size={12} aria-hidden />{response}</span> : null}
            </p>
          </div>
        </div>

        {reg ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.registration)}</h2>
            {reg.status === "verified" ? (
              <p className="plan-text">
                {reg.body === "OTHER" ? reg.body_other : reg.body} · {reg.number} · {c(TEXT.until, { d: reg.expires_on })}
              </p>
            ) : (
              <p className="plan-fine">{reg.status === "expired" ? c(TEXT.expired) : reg.status === "pending" ? c(TEXT.pending) : ""}</p>
            )}
          </section>
        ) : null}

        {designer.bio ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.about)}</h2>
            <p className="plan-text">{designer.bio}</p>
            <p className="plan-fine mt-2">
              {[
                designer.price_from ? c(UI.from, { n: formatPrice(designer.price_from) }) : "",
                designer.turnaround_days ? c(TEXT.turnaround, { n: designer.turnaround_days }) : "",
                designer.languages.length ? `${c(TEXT.languages)}: ${designer.languages.map((l) => c(TEXT[l as "sw" | "en"])).join(", ")}` : "",
              ].filter(Boolean).join(" · ")}
            </p>
          </section>
        ) : null}

        {designer.services.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.services)}</h2>
            <div className="wizard-chips">
              {designer.services.map((key) => <span key={key} className="filter-chip is-static">{c(SERVICES[key])}</span>)}
            </div>
          </section>
        ) : null}

        {designer.regions.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.regions)}</h2>
            <p className="plan-text plan-inline"><MapPin size={14} aria-hidden /> {designer.regions.join(", ")}</p>
          </section>
        ) : null}

        <Link href={`/plans/request?designer=${designer.id}`} className="btn-primary flex items-center justify-center gap-2 w-full py-3 text-sm mt-4">
          <PencilRuler size={16} aria-hidden />
          {c(TEXT.ask)}
        </Link>

        {designer.portfolio.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.portfolio)}</h2>
            <div className="plan-portfolio">
              {designer.portfolio.map((item) => (
                <figure key={item.url}>
                  <img src={item.url} alt={item.caption} loading="lazy" decoding="async" />
                  <figcaption>
                    {[item.caption, item.region, item.year, c(item.built ? TEXT.built : TEXT.concept)].filter(Boolean).join(" · ")}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : null}

        {designer.plans?.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(TEXT.plans)}</h2>
            <div className="listing-grid plan-grid">
              {designer.plans.map((plan, index) => <PlanCard key={plan.id} plan={plan} index={index} />)}
            </div>
          </section>
        ) : null}

        <ReviewList designerId={designer.id} />

        <section className="plan-section plan-share-row">
          <a className="plan-link-btn" href={whatsappShare(c(EXTRA.shareDesigner, { t: designer.firm_name || designer.name }), `${window.location.origin}/designers/${designer.id}`)} target="_blank" rel="noreferrer">
            <Share2 size={14} aria-hidden />
            {c(EXTRA.share)}
          </a>
        </section>

        <div className="plan-report-row">
          <ReportSheet targetType="designer" targetId={designer.id} />
        </div>
      </div>

      {designer.phone || designer.whatsapp ? (
        <div className="detail-cta-bar plan-cta">
          <div className="detail-cta-row">
            {designer.phone ? (
              <a href={phoneTelHref(designer.phone)} className="detail-cta"><Phone size={16} />{c(UI.call)}</a>
            ) : null}
            {designer.whatsapp || designer.phone ? (
              <a href={phoneWaHref(designer.whatsapp || designer.phone)} className="detail-cta detail-cta-secondary" target="_blank" rel="noreferrer" aria-label={c(UI.whatsapp)}>
                <MessageCircle size={16} />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}
