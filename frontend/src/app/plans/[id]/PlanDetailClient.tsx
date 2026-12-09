"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Award, Bookmark, BookmarkCheck, Check, ChevronRight, Columns3, Hammer, LandPlot, Boxes, MessageCircle, MessageSquareText, Pencil, Phone, Share2, ShieldCheck, ShoppingBag } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import PhotoGallery from "@/components/PhotoGallery";
import { DetailSkeleton } from "@/components/Skeletons";
import VerifiedBadge from "@/components/VerifiedBadge";
import FitChecker from "@/components/plans/FitChecker";
import LegalNotes, { PermitSteps } from "@/components/plans/LegalNotes";
import { PlanBlank } from "@/components/plans/PlanCard";
import OrderSheet from "@/components/plans/OrderSheet";
import ReportSheet from "@/components/plans/ReportSheet";
import ReviewList from "@/components/plans/ReviewList";
import { RatingLine } from "@/components/plans/Stars";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice, getAuthUser, getToken, phoneTelHref, phoneWaHref, redirectToLogin } from "@/lib/api";
import { fetchMyPlanOrders, fetchPlan, inquirePlan, recordPlanView, savePlan, type Plan, type PlanOrder } from "@/lib/plans/api";
import {
  CONCEPT_LABEL,
  ESTIMATE_LABEL,
  EXTRA,
  FINISHES,
  FORMATS,
  FOUNDATIONS,
  INCLUDED,
  LICENSES,
  ORDER,
  READINESS,
  ROOFS,
  SELLER_TYPES,
  STRUCTURES,
  STYLES,
  UI,
  VERIFIED_MARK,
} from "@/lib/plans/copy";
import { VIEW_DWELL_MS } from "@/lib/productFlags";
import { afterSheet } from "@/lib/plans/afterSheet";
import { MATERIALS_NOTE_KEY, materialsNote, readCompare, toggleCompare, whatsappShare, writeCompare } from "@/lib/plans/orders";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";
import { POST_ENTRY } from "@/lib/plans/copy";

const FACT = {
  bedrooms: { sw: "Vyumba vya kulala", en: "Bedrooms" },
  bathrooms: { sw: "Mabafu", en: "Bathrooms" },
  toilets: { sw: "Vyoo", en: "Toilets" },
  floors: { sw: "Ghorofa", en: "Floors" },
  area: { sw: "Eneo la nyumba", en: "Built-up area" },
  footprint: { sw: "Kipimo cha nyumba", en: "Footprint" },
  plot: { sw: "Kiwanja cha chini", en: "Minimum plot" },
  style: { sw: "Mtindo", en: "Style" },
  roof: { sw: "Paa", en: "Roof" },
  foundation: { sw: "Msingi", en: "Foundation" },
  structure: { sw: "Muundo", en: "Structure" },
  ceiling: { sw: "Urefu wa dari", en: "Ceiling height" },
  staff: { sw: "Nyumba ya mfanyakazi", en: "Staff quarters" },
  yes: { sw: "Ndiyo", en: "Yes" },
  finish: { sw: "Kiwango cha umaliziaji", en: "Finish level" },
  basis: { sw: "Kwa m² ya nyumba", en: "Per m² of building" },
  sheet: { sw: "Ukubwa wa karatasi", en: "Sheet size" },
  scale: { sw: "Skeli", en: "Scale" },
  formats: { sw: "Muundo wa faili", en: "File formats" },
  code: { sw: "Namba ya ramani", en: "Plan code" },
  metric: { sw: "Vipimo vya mita", en: "Metric units" },
  gone: { sw: "Ramani hii haipatikani", en: "This plan is not available" },
  edit: { sw: "Hariri", en: "Edit" },
  draft: { sw: "Rasimu: wateja hawaioni bado", en: "Draft: buyers cannot see it yet" },
  msgTitle: { sw: "Tuma ujumbe kwa mbunifu", en: "Message the designer" },
  noNumber: { sw: "Mbunifu huyu hajaweka namba. Muulize kwenye chat ya Jengo.", en: "This designer has no number listed. Ask in the Jengo chat." },
  services: { sw: "Huduma za ziada", en: "Extra services" },
  profile: { sw: "Angalia wasifu", en: "View profile" },
  permitNote: { sw: "Namba hizi zimetolewa na muuzaji.", en: "These numbers were given by the seller." },
};

export default function PlanDetailClient({ id }: { id: string }) {
  const router = useRouter();
  const { c, lang } = usePlansCopy();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [gone, setGone] = useState(false);
  const [saved, setSaved] = useState(false);
  const [views, setViews] = useState(0);
  // Shown when a call or WhatsApp number is missing or the request fails; offers the chat instead.
  const [contactNote, setContactNote] = useState<string | null>(null);
  const [myOrder, setMyOrder] = useState<PlanOrder | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderKey, setOrderKey] = useState(0);
  const [compare, setCompare] = useState<string[]>(() => readCompare(getAuthUser()?.user_id));
  const [compareNote, setCompareNote] = useState("");

  // The newest order this person has for this plan (any status but closed ones).
  useEffect(() => {
    if (!getToken()) return;
    fetchMyPlanOrders()
      .then((res) => setMyOrder(res.items.find((o) => o.plan_id === id && !["declined", "cancelled", "expired"].includes(o.status)) || null))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    let stop = false;
    fetchPlan(id)
      .then((res) => {
        if (stop) return;
        setPlan(res);
        setSaved(Boolean(res.saved));
        setViews(res.views_count || 0);
      })
      .catch(() => {
        if (!stop) setGone(true);
      })
      .finally(() => {
        if (!stop) setLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [id]);

  useEffect(() => {
    if (!plan || plan.status !== "published" || plan.is_owner) return;
    const timer = window.setTimeout(() => {
      recordPlanView(plan.id)
        .then((res) => setViews(res.views_count))
        .catch(() => {});
    }, VIEW_DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [plan]);

  const back = () => goBack(router);

  if (loading) {
    return (
      <main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }}>
        <DetailSkeleton />
      </main>
    );
  }
  if (gone || !plan) {
    return (
      <main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }}>
        <div className="text-center py-16 px-5">
          <p className="text-lg font-semibold mb-2">{c(FACT.gone)}</p>
          <Link href="/plans" className="btn-primary inline-flex px-5 py-3 text-sm">{c(UI.tileLong)}</Link>
        </div>
      </main>
    );
  }

  const attrs = plan.attributes || {};
  const media = plan.media || [];
  const photos = [plan.cover_url, ...media.filter((m) => m.kind === "gallery" || m.kind === "built").map((m) => m.url)].filter(Boolean) as string[];
  const previews = media.filter((m) => m.kind === "preview");
  const included = Object.entries(INCLUDED).filter(([key]) => attrs.included?.[key]);
  const signed = plan.readiness === "permit_set_signed" || plan.readiness === "construction_set";
  const signers = attrs.signers || {};
  const seller = plan.seller;

  const facts: [string, string][] = [
    [c(FACT.bedrooms), plan.bedrooms != null ? String(plan.bedrooms) : ""],
    [c(FACT.bathrooms), plan.bathrooms != null ? String(plan.bathrooms) : ""],
    [c(FACT.toilets), plan.toilets != null ? String(plan.toilets) : ""],
    [c(FACT.floors), plan.floors ? String(plan.floors) : ""],
    [c(FACT.area), plan.built_area_m2 ? `${plan.built_area_m2} m²` : ""],
    [c(FACT.footprint), plan.footprint_w && plan.footprint_d ? `${plan.footprint_w} × ${plan.footprint_d} m` : ""],
    [c(FACT.plot), plan.min_plot_w && plan.min_plot_d ? `${plan.min_plot_w} × ${plan.min_plot_d} m` : plan.min_plot_area ? `${plan.min_plot_area} m²` : ""],
    [c(FACT.style), c(STYLES[plan.style])],
    [c(FACT.roof), c(ROOFS[attrs.roof_type || ""])],
    [c(FACT.foundation), c(FOUNDATIONS[attrs.foundation_type || ""])],
    [c(FACT.structure), c(STRUCTURES[attrs.structure_type || ""])],
    [c(FACT.ceiling), plan.ceiling_height ? `${plan.ceiling_height} m` : ""],
    [c(FACT.staff), attrs.staff_quarters ? c(FACT.yes) : ""],
  ].filter(([, value]) => value) as [string, string][];

  const needLogin = () => {
    if (getToken()) return false;
    redirectToLogin();
    return true;
  };

  const contact = async (channel: "call" | "whatsapp") => {
    if (needLogin()) return;
    try {
      const res = await inquirePlan(plan.id, channel);
      const number = channel === "whatsapp" ? res.whatsapp || res.phone : res.phone;
      if (!number) {
        setContactNote(c(FACT.noNumber));
        return;
      }
      window.location.href = channel === "whatsapp" ? phoneWaHref(number) : phoneTelHref(number);
    } catch (err) {
      setContactNote(err instanceof Error ? err.message : "");
    }
  };

  const openChat = () => {
    if (needLogin()) return;
    router.push(`/plans/${plan.id}/chat`);
  };

  const startOrder = () => {
    if (needLogin()) return;
    setOrderKey((k) => k + 1);
    setOrderOpen(true);
  };

  const shareUrl = typeof window === "undefined" ? `/plans/${plan.id}` : `${window.location.origin}/plans/${plan.id}`;
  const inCompare = compare.includes(plan.id);
  const flipCompare = () => {
    const next = toggleCompare(compare, plan.id);
    if (!next) {
      setCompareNote(c(EXTRA.compareFull));
      return;
    }
    setCompareNote("");
    setCompare(next);
    writeCompare(getAuthUser()?.user_id, next);
  };

  // The materials quote form reads this once and prefills its message.
  const rememberMaterials = () => {
    try {
      window.sessionStorage.setItem(MATERIALS_NOTE_KEY, materialsNote(plan, lang));
    } catch {}
  };

  const toggleSave = async () => {
    if (needLogin()) return;
    const next = !saved;
    setSaved(next);
    try {
      await savePlan(plan.id, next);
    } catch {
      setSaved(!next);
    }
  };

  return (
    <main className="min-h-screen plan-detail" style={{ backgroundColor: "var(--bg)" }}>
      <div className="detail-hero-slot">
        {photos.length ? (
          <PhotoGallery key={plan.id} images={photos} fallback={null} onDismiss={back} />
        ) : (
          <div className="detail-hero is-blank">
            <PlanBlank plan={plan} />
          </div>
        )}
        <button type="button" onClick={back} className="detail-float-btn detail-back" aria-label="Back">
          <ArrowLeft size={18} color="currentColor" />
        </button>
      </div>

      <div className="canvas-read px-4 pt-4 plan-body">
        {plan.status !== "published" ? <p className="plan-note-strip">{c(FACT.draft)}</p> : null}
        <div className="plan-badges-row">
          <span className={signed ? "plan-badge is-strong" : "plan-badge"}>{c(READINESS[plan.readiness]?.label)}</span>
          {plan.seller_verified ? (
            <span className="plan-badge is-verified">
              <ShieldCheck size={13} aria-hidden />
              {c(VERIFIED_MARK)}
            </span>
          ) : plan.readiness !== "concept" ? (
            <span className="plan-badge">{c({ sw: "Usajili haujahakikiwa", en: "Registration not verified" })}</span>
          ) : null}
        </div>
        <h1 className="detail-title plan-title">{plan.title}</h1>
        <p className="plan-fine">
          {c(FACT.code)}: <strong>{plan.code}</strong>
          {views ? ` · ${c(UI.views, { n: views })}` : ""}
        </p>
        <RatingLine rating={plan.rating} />
        {plan.concept_label ? <p className="plan-concept">{c(CONCEPT_LABEL)}</p> : null}
        <p className="plan-price">{plan.price_from ? c(UI.from, { n: formatPrice(plan.price_from) }) : ""}</p>

        <section className="plan-section">
          <dl className="plan-facts-grid">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {plan.description ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(UI.details)}</h2>
            <p className="plan-text">{plan.description}</p>
            {attrs.features?.length ? (
              <div className="wizard-chips mt-3">
                {attrs.features.map((feature) => (
                  <span key={feature} className="filter-chip is-static">{feature}</span>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {plan.cost_low && plan.cost_high ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(UI.estimate)}</h2>
            <p className="plan-estimate">
              TSh {formatPrice(plan.cost_low)} – {formatPrice(plan.cost_high)}
            </p>
            <p className="plan-estimate-label">{c(ESTIMATE_LABEL)}</p>
            <p className="plan-fine">
              {[attrs.finish_level ? `${c(FACT.finish)}: ${c(FINISHES[attrs.finish_level])}` : "", c(FACT.basis)].filter(Boolean).join(" · ")}
            </p>
            {attrs.cost_assumptions ? <p className="plan-text mt-2">{attrs.cost_assumptions}</p> : null}
            <LegalNotes only={["estimate"]} compact />
          </section>
        ) : null}

        {included.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(UI.included)}</h2>
            <ul className="plan-checks">
              {included.map(([key, label]) => (
                <li key={key}>
                  <Check size={14} aria-hidden />
                  {c(label)}
                </li>
              ))}
            </ul>
            <p className="plan-fine mt-2">
              {[
                attrs.formats?.length ? `${c(FACT.formats)}: ${attrs.formats.map((f) => c(FORMATS[f])).join(", ")}` : "",
                attrs.sheet_size ? `${c(FACT.sheet)}: ${attrs.sheet_size}` : "",
                attrs.scale ? `${c(FACT.scale)}: ${attrs.scale}` : "",
                attrs.metric !== false ? c(FACT.metric) : "",
              ].filter(Boolean).join(" · ")}
            </p>
          </section>
        ) : null}

        {previews.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(UI.previews)}</h2>
            <div className="plan-previews no-scrollbar">
              {previews.map((m) => (
                <img key={m.id} src={m.url} alt="" loading="lazy" decoding="async" />
              ))}
            </div>
          </section>
        ) : null}

        {plan.packages.length ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(UI.packages)}</h2>
            {myOrder ? (
              <Link href={`/plans/orders/${myOrder.id}`} className="plan-owned">
                {myOrder.access ? <Award size={18} aria-hidden /> : <ShoppingBag size={18} aria-hidden />}
                <span className="plan-owned-text">
                  <span>{c(myOrder.access ? ORDER.owned : ORDER.openOrder)}</span>
                  <span className="plan-fine">{myOrder.code}{myOrder.licence_no ? ` · ${myOrder.licence_no}` : ""}</span>
                </span>
                <ChevronRight size={18} aria-hidden />
              </Link>
            ) : null}
            <ul className="plan-packages">
              {plan.packages.map((pkg) => (
                <li key={pkg.id || pkg.name}>
                  <div className="plan-package-head">
                    <strong>{pkg.name}</strong>
                    <span>TSh {formatPrice(pkg.price)}</span>
                  </div>
                  <p className="plan-fine">
                    {[
                      c(LICENSES[pkg.license]?.label),
                      pkg.formats.map((f) => c(FORMATS[f])).join(", "),
                      pkg.revisions ? c(UI.revisions, { n: pkg.revisions }) : "",
                      pkg.delivery_days ? c(UI.days, { n: pkg.delivery_days }) : "",
                      pkg.modifications ? c(UI.modifications) : "",
                    ].filter(Boolean).join(" · ")}
                  </p>
                  <p className="plan-fine">{c(LICENSES[pkg.license]?.note)}</p>
                </li>
              ))}
            </ul>
            {attrs.services && Object.keys(attrs.services).length ? (
              <div className="mt-3">
                <p className="wizard-label">{c(FACT.services)}</p>
                <ul className="plan-checks">
                  {(["adaptation", "modification"] as const).map((key) => {
                    const svc = attrs.services?.[key];
                    if (!svc?.offered) return null;
                    return (
                      <li key={key}>
                        <Check size={14} aria-hidden />
                        {c(key === "adaptation" ? UI.adaptation : UI.modification)}
                        {" · "}
                        {svc.price_from && !svc.quote ? c(UI.from, { n: formatPrice(svc.price_from) }) : c(UI.quote)}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
            {!plan.is_owner && plan.status === "published" && !myOrder && plan.packages.some((p) => p.id) ? (
              <button type="button" className="btn-primary plan-buy-btn order-cta" onClick={startOrder}>
                <ShoppingBag size={16} aria-hidden />
                {c(ORDER.order)}
              </button>
            ) : null}
            <LegalNotes only={["copyright"]} compact />
          </section>
        ) : null}

        {signed && signers.architect_name ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(UI.signers)}</h2>
            <dl className="plan-facts-grid is-wide">
              <div>
                <dt>{c(UI.architect)}</dt>
                <dd>
                  {signers.architect_name} · AQRB {signers.architect_aqrb}
                  {signers.architect_valid_until ? ` · ${c(UI.validUntil, { d: signers.architect_valid_until })}` : ""}
                </dd>
              </div>
              {signers.engineer_name ? (
                <div>
                  <dt>{c(UI.engineer)}</dt>
                  <dd>{signers.engineer_name} · ERB {signers.engineer_erb}</dd>
                </div>
              ) : null}
              {signers.surveyor_name ? (
                <div>
                  <dt>{c(UI.surveyor)}</dt>
                  <dd>{signers.surveyor_name}{signers.surveyor_reg ? ` · ${signers.surveyor_reg}` : ""}</dd>
                </div>
              ) : null}
            </dl>
            <p className="plan-fine">{plan.seller_verified ? "" : c(FACT.permitNote)}</p>
            <LegalNotes only={["signatures"]} compact />
          </section>
        ) : null}

        <FitChecker plan={plan} />

        {seller ? (
          seller.has_profile === false ? (
            // Posted without the optional designer profile: show the seller identity, no profile link.
            <div className="seller-card plan-seller">
            <span className="plan-avatar" aria-hidden>
              {seller.logo_url ? <img src={seller.logo_url} alt="" loading="lazy" /> : (seller.name || "?").slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="plan-seller-name">
                {seller.firm_name || seller.name}
                {seller.blue_tick ? <VerifiedBadge size="sm" /> : null}
              </span>
              <span className="plan-fine block">
                {[c(SELLER_TYPES[seller.seller_type]), seller.verified ? c(VERIFIED_MARK) : "", seller.response === "within_hour" ? c(UI.responseHour) : seller.response === "within_day" ? c(UI.responseDay) : ""].filter(Boolean).join(" · ")}
              </span>
            </span>
            </div>
          ) : (
            <Link href={`/designers/${seller.id}`} className="seller-card plan-seller">
            <span className="plan-avatar" aria-hidden>
              {seller.logo_url ? <img src={seller.logo_url} alt="" loading="lazy" /> : (seller.name || "?").slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="plan-seller-name">
                {seller.firm_name || seller.name}
                {seller.blue_tick ? <VerifiedBadge size="sm" /> : null}
              </span>
              <span className="plan-fine block">
                {[c(SELLER_TYPES[seller.seller_type]), seller.verified ? c(VERIFIED_MARK) : "", seller.response === "within_hour" ? c(UI.responseHour) : seller.response === "within_day" ? c(UI.responseDay) : ""].filter(Boolean).join(" · ")}
              </span>
            </span>
              <span className="plan-fine">{c(FACT.profile)}</span>
            </Link>
          )
        ) : null}

        {plan.status === "published" ? <ReviewList planId={plan.id} /> : null}

        <section className="plan-section plan-share-row">
          <a className="plan-link-btn" href={whatsappShare(c(EXTRA.shareText, { t: plan.title }), shareUrl)} target="_blank" rel="noreferrer">
            <Share2 size={14} aria-hidden />
            {c(EXTRA.share)}
          </a>
          <button type="button" className="plan-link-btn" aria-pressed={inCompare} onClick={flipCompare}>
            <Columns3 size={14} aria-hidden />
            {c(inCompare ? EXTRA.compareOn : EXTRA.compareAdd)}
          </button>
          {compare.length ? <Link href="/plans/compare" className="plan-link-btn">{c(EXTRA.compareOpen, { n: compare.length })}</Link> : null}
          {compareNote ? <p className="plan-fine w-full" role="status">{compareNote}</p> : null}
        </section>

        <section className="plan-section">
          <LegalNotes />
        </section>
        <PermitSteps />

        <nav className="plan-section plan-related" aria-label={c(UI.related)}>
          <p className="plan-h2">{c(UI.related)}</p>
          <div className="plan-shortcuts">
            <Link href="/home?category=plots" className="plan-shortcut"><LandPlot size={18} aria-hidden /><span>{c(UI.plots)}</span></Link>
            <Link href="/home?category=vifaa" className="plan-shortcut" onClick={rememberMaterials}><Boxes size={18} aria-hidden /><span>{c(EXTRA.materials)}</span></Link>
            <Link href="/kazi" className="plan-shortcut"><Hammer size={18} aria-hidden /><span>{c(UI.builders)}</span></Link>
          </div>
        </nav>

        <div className="plan-report-row">
          {plan.is_owner ? (
            <>
              <Link href={`/plans/new?id=${plan.id}`} className="plan-link-btn">
                <Pencil size={14} aria-hidden />
                {c(FACT.edit)}
              </Link>
              {seller?.has_profile === false ? (
                <Link href="/designers/me" className="plan-link-btn">{c(POST_ENTRY.promote)}</Link>
              ) : null}
            </>
          ) : (
            <ReportSheet targetType="plan" targetId={plan.id} />
          )}
        </div>
      </div>

      {!plan.is_owner && plan.status === "published" ? (
        <div className="detail-cta-bar plan-cta">
          <button type="button" className="soft-icon-btn" aria-label={c(saved ? UI.saved : UI.save)} aria-pressed={saved} onClick={toggleSave}>
            {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
          </button>
          <div className="detail-cta-row">
            <button type="button" className="detail-cta" onClick={openChat}>
              <MessageSquareText size={16} />
              {c(UI.ask)}
            </button>
            <button type="button" className="detail-cta detail-cta-secondary" aria-label={c(UI.call)} onClick={() => contact("call")}>
              <Phone size={16} />
            </button>
            <button type="button" className="detail-cta detail-cta-secondary" aria-label={c(UI.whatsapp)} onClick={() => contact("whatsapp")}>
              <MessageCircle size={16} />
            </button>
          </div>
        </div>
      ) : null}

      {orderOpen || orderKey ? (
        <OrderSheet key={orderKey} plan={plan} open={orderOpen} onClose={() => setOrderOpen(false)} onOrdered={setMyOrder} />
      ) : null}

      <BottomSheet open={contactNote !== null} title={c(FACT.msgTitle)} onClose={() => setContactNote(null)}>
        <div className="plan-form">
          {contactNote ? <p className="sheet-copy">{contactNote}</p> : null}
          <button
            type="button"
            className="btn-primary w-full"
            onClick={() => {
              // Register before closing: the sheet pops its history entry, then the chat opens.
              afterSheet(openChat);
              setContactNote(null);
            }}
          >
            {c(UI.ask)}
          </button>
        </div>
      </BottomSheet>
    </main>
  );
}
