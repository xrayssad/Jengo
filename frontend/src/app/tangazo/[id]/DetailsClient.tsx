"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ViewTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Eye, Mail, MapPin, Phone, Send, Share2 } from "lucide-react";
import { haptic, motionDur, moveSpring, usePrefersReducedMotion } from "@/lib/motion";
import {
  catLabel,
  catShort,
  fetchListing,
  getAuthUser,
  formatPrice,
  needsLogin,
  peekListing,
  recordListingView,
  redirectToLogin,
  listingPhones,
  listingUnit,
  periodLabel,
  phoneTelHref,
  timeAgo,
  unitLabel,
  type Listing,
} from "@/lib/api";
import { formatViews, viewCount, warnMissingViews } from "@/lib/browse";
import { VIEW_DWELL_MS } from "@/lib/productFlags";
import { useT } from "@/lib/i18n";
import { listingHref, markMissing, moveBrowse, readFrozen, setBrowseDir, takeBrowseDir } from "@/lib/listSession";
import AmenityRow from "@/components/AmenityRow";
const ListingMap = dynamic(() => import("@/components/ListingMap"), { ssr: false });
import ListingFacts, { shareText } from "@/components/ListingFacts";
import PlotDetail, { HomeSaleDetail } from "@/components/PlotDetail";
import PriceBreakdown from "@/components/PriceBreakdown";
import { canonicalCategory, dealOf } from "@/lib/categories.config";
import SaveButton from "@/components/SaveButton";
import SocialActions from "@/components/SocialActions";
import PhotoGallery from "@/components/PhotoGallery";
import PhotoBlank from "@/components/PhotoBlank";
import PosterName from "@/components/PosterName";
import ReportImpersonation from "@/components/ReportImpersonation";
import { DetailSkeleton } from "@/components/Skeletons";

function DetailCtaBar({ children }: { children: ReactNode }) {
  const barRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    setHost(document.body);
  }, []);

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => {
      const box = el.getBoundingClientRect().height;
      const pad = Number.parseFloat(getComputedStyle(el).paddingBottom) || 0;
      const safe = Math.max(0, pad - 12);
      root.style.setProperty("--cta-h", `${Math.max(0, Math.ceil(box - safe))}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cta-h");
    };
  }, [host]);

  if (!host) return null;
  return createPortal(
    <div ref={barRef} className="detail-cta-bar">
      {children}
    </div>,
    host,
  );
}

function shownPlace(location?: string | null, city?: string | null) {
  const parts = [location, city]
    .filter(Boolean)
    .join(", ")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const unique: string[] = [];
  for (const part of parts) {
    const prev = unique[unique.length - 1];
    if (prev && prev.toLowerCase() === part.toLowerCase()) continue;
    unique.push(part);
  }
  return unique.join(", ") || "—";
}

export default function DetailsClient({ id: routeId, overlay = false }: { id: string; overlay?: boolean }) {
  const [id, setId] = useState(routeId);
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from");
  const debugViews = process.env.NODE_ENV !== "production" && params.get("debugViews") === "1";
  const [viewDebug, setViewDebug] = useState("");
  const t = useT();
  const vtName = from === "hero" || from === "rail" ? `listing-${from}-${id}` : `listing-${id}`;
  const [item, setItem] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gone, setGone] = useState(false);
  const [qty, setQty] = useState("1");
  const [sent, setSent] = useState(false);
  const [browseReady, setBrowseReady] = useState(false);
  const [rev, setRev] = useState(0);
  const [swap, setSwap] = useState<"" | "next" | "prev">("");
  const [sheetSettled, setSheetSettled] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const shiftRef = useRef(0);
  const dragRef = useRef<{ y: number; shift: number; lastY: number; lastT: number; moved: boolean } | null>(null);
  const trackedId = useRef("");
  const pageRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  if (trackedId.current !== id) {
    trackedId.current = id;
    const dir = takeBrowseDir();
    setSwap(dir === "next" || dir === "prev" ? dir : "");
    setSheetSettled(false);
  }
  const reduce = usePrefersReducedMotion();

  useLayoutEffect(() => {
    setId(routeId);
  }, [routeId]);

  useEffect(() => {
    if (!swap) return;
    const node = pageRef.current;
    if (!node) return;
    let finished = false;
    const clear = (event?: Event) => {
      if (event && event.target !== node) return;
      if (finished) return;
      finished = true;
      node.style.removeProperty("transform");
      node.style.removeProperty("will-change");
      node.style.removeProperty("filter");
      setSwap("");
    };
    node.addEventListener("animationend", clear);
    const backup = window.setTimeout(clear, reduce ? 0 : 320);
    return () => {
      node.removeEventListener("animationend", clear);
      window.clearTimeout(backup);
    };
  }, [swap, id, reduce]);

  useEffect(() => {
    setBrowseReady(true);
  }, []);

  useEffect(() => {
    setQty("1");
    setSent(false);
  }, [id]);

  useLayoutEffect(() => {
    const cached = peekListing(id);
    setGone(false);
    setError("");
    if (cached) {
      setItem(cached);
      setLoading(false);
    } else {
      setItem(null);
      setLoading(true);
    }
    if (overlay) {
      const node = document.querySelector(".detail-overlay");
      if (node instanceof HTMLElement) node.scrollTop = 0;
      return;
    }
    window.scrollTo(0, 0);
  }, [id, overlay]);

  useEffect(() => {
    let stop = false;
    const cached = peekListing(id);
    if (!cached) setLoading(true);
    (async () => {
      try {
        const data = await fetchListing(id);
        if (!stop) {
          setItem(data);
          setError("");
        }
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (!stop && (status === 404 || status === 410)) {
          setGone(true);
          setItem(null);
          setError("");
          markMissing(id);
          setRev((n) => n + 1);
        } else if (!stop && !cached) setError(e instanceof Error ? e.message : "Not available");
      } finally {
        if (!stop) setLoading(false);
      }
    })();
    return () => {
      stop = true;
    };
  }, [id]);

  useEffect(() => {
    if (loading || !item || gone) return;
    let timer = 0;
    let stop = false;
    const arm = () => {
      window.clearTimeout(timer);
      if (stop || document.hidden) return;
      timer = window.setTimeout(() => {
        if (stop || document.hidden) return;
        void recordListingView(item.id).then((res) => {
          if (stop || !res.counted) {
            if (debugViews) setViewDebug(res.counted ? "" : `skipped: ${res.reason}`);
            return;
          }
          if (debugViews) setViewDebug(`counted ${res.views_count}`);
          setItem((cur) => (cur && cur.id === item.id ? { ...cur, views: res.views_count, views_count: res.views_count } : cur));
        });
      }, VIEW_DWELL_MS);
    };
    arm();
    const onVis = () => {
      if (document.hidden) window.clearTimeout(timer);
      else arm();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [id, loading, gone, item?.id]);

  useEffect(() => {
    if (item && viewCount(item) == null) warnMissingViews(item.id, `GET /listings/${item.id}`);
  }, [item]);

  const phones = item ? listingPhones(item) : [];
  const callHref = phones[0] ? phoneTelHref(phones[0]) : "";
  const ago = item ? timeAgo(item.created_at) : "";
  const place = shownPlace(item?.location, item?.city);

  const specs = item
    ? [
        {
          label: "Type",
          value: catShort[item.category || ""] || catLabel[item.category || ""] || "—",
        },
        {
          label: item.category === "vifaa" ? "Unit" : "Period",
          value:
            item.category === "vifaa"
              ? unitLabel(listingUnit(item)) || "—"
              : (periodLabel(item.period) || "—").replace(/^\//, "") || "—",
        },
        item.category === "vifaa" && item.stock != null
          ? { label: "Stock", value: String(item.stock) }
          : { label: "Status", value: "Open" },
        item.city || item.location
          ? { label: "Area", value: item.city || String(item.location || "").split(",")[0] || "—" }
          : { label: "Photos", value: String((item.images || []).filter(Boolean).length || 0) },
      ]
    : [];

  const description =
    item &&
    (phones.length
      ? item.description?.replace(/\n*(?:Simu|Phone):\s*.+$/m, "").trim()
      : item.description?.trim());

  const frozen = useMemo(() => (browseReady ? readFrozen() : null), [browseReady, id, rev]);
  const inContext = Boolean(frozen && frozen.ids.includes(id));

  const neighbor = (dir: 1 | -1) => {
    const current = readFrozen();
    if (!current || !current.ids.includes(id)) return null;
    const missing = new Set(current.missing);
    let index = current.ids.indexOf(id);
    while (true) {
      index += dir;
      if (index < 0 || index >= current.ids.length) return null;
      const next = current.ids[index];
      if (!missing.has(next)) return next;
    }
  };

  const prevId = inContext ? neighbor(-1) : null;
  const nextId = inContext ? neighbor(1) : null;

  const go = (nextId: string, dir: 1 | -1) => {
    const source = readFrozen()?.source || "feed";
    if (!reduce) setBrowseDir(dir > 0 ? "next" : "prev");
    moveBrowse(nextId);
    const href = listingHref(nextId, source);
    if (overlay) {
      setId(nextId);
      window.history.replaceState(window.history.state, "", href);
      return;
    }
    router.replace(href, { scroll: false });
  };

  const close = () => {
    if (overlay) router.back();
    else router.push("/home");
  };

  const collapsedShift = () => Math.round(window.innerHeight * 0.47);

  const placeSheet = (px: number, animate: boolean) => {
    const node = sheetRef.current;
    const max = collapsedShift();
    const next = Math.max(0, px);
    shiftRef.current = next;
    if (!node) return;
    const reduceNow = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.style.transition = animate && !reduceNow ? "translate 280ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    node.style.translate = `-50% ${next}px`;
    const hero = pageRef.current?.querySelector<HTMLElement>(".detail-hero");
    if (hero) {
      const travel = max ? 1 - Math.min(next, max) / max : 0;
      hero.style.setProperty("--parallax", `${Math.round(travel * 36)}px`);
    }
  };

  const stage = Boolean(item) && !loading && !gone;

  useLayoutEffect(() => {
    if (!stage) return;
    const reduceNow = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    placeSheet(reduceNow ? 0 : collapsedShift(), false);
    setSheetOpen(reduceNow);
  }, [id, stage]);

  const onSheetDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      y: event.clientY,
      shift: shiftRef.current,
      lastY: event.clientY,
      lastT: event.timeStamp,
      moved: false,
    };
  };

  const onSheetMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dy = event.clientY - drag.y;
    if (Math.abs(dy) > 6) drag.moved = true;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    placeSheet(drag.shift + dy, false);
  };

  const onSheetUp = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    const max = collapsedShift();
    if (!drag.moved) {
      const open = shiftRef.current > 8;
      placeSheet(open ? 0 : max, true);
      setSheetOpen(open);
      haptic("light");
      return;
    }
    const dt = Math.max(1, event.timeStamp - drag.lastT);
    const velocity = (event.clientY - drag.lastY) / dt;
    const cur = shiftRef.current;
    if (cur > max + 64 || (velocity > 0.55 && cur > max * 0.8)) {
      close();
      return;
    }
    const open = velocity < -0.35 || cur < max * 0.5;
    placeSheet(open ? 0 : max, true);
    setSheetOpen(open);
    haptic("light");
  };

  useEffect(() => {
    if (!inContext) return;
    const card = document.querySelector<HTMLElement>(".more-card.is-on");
    const scroller = card?.parentElement;
    if (card && scroller) {
      const left = card.offsetLeft - (scroller.clientWidth - card.offsetWidth) / 2;
      scroller.scrollTo({ left: Math.max(0, left) });
    }
    const near = [prevId, nextId].filter((value): value is string => Boolean(value));
    let stop = false;
    const images: HTMLImageElement[] = [];
    for (const nearId of near) {
      void (async () => {
        let row = peekListing(nearId);
        if (!row) {
          try {
            row = await fetchListing(nearId);
          } catch (err) {
            const status = (err as { status?: number }).status;
            if (status === 404 || status === 410) {
              markMissing(nearId);
              setRev((n) => n + 1);
            }
            return;
          }
        }
        if (stop || !row) return;
        setRev((n) => n + 1);
        const src = (row.images || []).find(Boolean);
        if (!src) return;
        const img = new Image();
        img.src = src;
        images.push(img);
      })();
    }
    return () => {
      stop = true;
      for (const img of images) img.src = "";
    };
  }, [inContext, prevId, nextId]);

  return (
    <main ref={pageRef} key={id} className={`detail-page${stage ? " is-stage" : ""}${swap ? ` is-swap-${swap}` : ""}`}>
      {loading && <DetailSkeleton />}
      {!loading && error && (
        <div className="text-center py-16 px-5">
          <p className="text-lg font-semibold mb-2" style={{ color: "var(--error)" }}>{error}</p>
          <button type="button" onClick={close} className="text-sm font-semibold" style={{ color: "var(--mocha)" }}>
            {t("back")}
          </button>
        </div>
      )}
      {!loading && gone && (
        <div className="detail-gone">
          <button type="button" onClick={close} className="detail-float-btn detail-back" aria-label={t("back")}>
            <ArrowLeft size={18} color="currentColor" />
          </button>
          {prevId ? (
            <button type="button" className="detail-step detail-step-prev" aria-label={t("prevListing")} onClick={() => go(prevId, -1)}>
              <ChevronLeft size={18} />
            </button>
          ) : null}
          {nextId ? (
            <button type="button" className="detail-step detail-step-next" aria-label={t("nextListing")} onClick={() => go(nextId, 1)}>
              <ChevronRight size={18} />
            </button>
          ) : null}
          <p>{t("gone")}</p>
        </div>
      )}
      {!loading && item && !gone && (
        <>
          <div className="detail-hero-slot">
            {(item.images || []).some(Boolean) ? (
            <ViewTransition name={vtName} share="listing-morph" default="none">
            <PhotoGallery
              key={id}
              images={item.images}
              onDismiss={close}
              onEdge={(dir) => {
                const next = neighbor(dir);
                if (next) go(next, dir);
              }}
              fallback={null}
            />
            </ViewTransition>
            ) : (
            <div className="detail-hero is-blank">
              <PhotoBlank item={item} variant="detail" />
              {item.owner_id && getAuthUser()?.user_id === item.owner_id ? (
                <Link href="/weka-tangazo" className="btn-primary photo-add-btn">{t("photo.add")}</Link>
              ) : null}
            </div>
            )}
            <button
              type="button"
              onClick={close}
              className="detail-float-btn detail-back"
              aria-label={t("back")}
            >
              <ArrowLeft size={18} color="currentColor" />
            </button>
            {prevId ? (
              <button type="button" className="detail-step detail-step-prev" aria-label={t("prevListing")} onClick={() => go(prevId, -1)}>
                <ChevronLeft size={18} />
              </button>
            ) : null}
            {nextId ? (
              <button type="button" className="detail-step detail-step-next" aria-label={t("nextListing")} onClick={() => go(nextId, 1)}>
                <ChevronRight size={18} />
              </button>
            ) : null}
            <div className="detail-float-row">
              <button
                type="button"
                className="detail-float-btn"
                aria-label="Share"
                onClick={() => {
                  const url = `${window.location.origin}/tangazo/${item.id}`;
                  const text = shareText(item);
                  const data = { title: item.title, text, url };
                  if (navigator.share) {
                    navigator.share(data).catch(() => {
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
                    });
                    return;
                  }
                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
                }}
              >
                <Share2 size={16} />
              </button>
              <SaveButton item={item} variant="heart" size={18} className="detail-float-btn" />
            </div>
          </div>

          <motion.div
            ref={sheetRef}
            className={`detail-sheet canvas-read${sheetOpen ? " is-expanded" : ""}${sheetSettled ? " is-settled" : ""}`}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={reduce ? { duration: motionDur.fast } : moveSpring}
            onAnimationComplete={() => {
              const node = sheetRef.current;
              if (node) {
                node.style.removeProperty("transform");
                node.style.removeProperty("will-change");
                node.style.removeProperty("filter");
              }
              setSheetSettled(true);
            }}
          >
            <div
              className="detail-sheet-head"
              onPointerDown={onSheetDown}
              onPointerMove={onSheetMove}
              onPointerUp={onSheetUp}
              onPointerCancel={onSheetUp}
            >
              <div className="detail-grab" aria-hidden />
              <ViewTransition enter="detail-copy" default="none">
              <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="detail-price">
                    TZS {formatPrice(item.price)}
                    <span className="detail-unit">
                      {canonicalCategory(item.category) === "rooms-houses" && dealOf(item) === "sale"
                        ? t("deal.saleTag")
                        : item.category === "vifaa"
                        ? listingUnit(item)
                          ? `/ ${unitLabel(listingUnit(item))}`
                          : ""
                        : periodLabel(item.period)}
                    </span>
                  </p>
                  <p className="detail-place">
                    <MapPin size={14} color="var(--muted)" />
                    <span>{place}</span>
                  </p>
                </div>
                <div className="detail-meta">
                  {viewCount(item) != null ? (
                    <span className="detail-views">
                      <Eye size={14} aria-hidden />
                      {t("views", { n: formatViews(viewCount(item) || 0) })}
                    </span>
                  ) : null}
                  {viewDebug ? <span className="fit-note">{viewDebug}</span> : null}
                  {item.views_7d != null ? <span className="fit-note">{t("views.week", { n: formatViews(item.views_7d) })}</span> : null}
                  {ago ? <span className="time-pill shrink-0">{ago}</span> : null}
                </div>
              </div>
              <h1 className="detail-title">{item.title}</h1>
              <p className="detail-accent">{catLabel[item.category || ""] || catShort[item.category || ""] || ""}</p>
              </div>
              </ViewTransition>
            </div>
            <div className="detail-sheet-scroll">
            <AmenityRow item={item} />
            <ListingFacts item={item} />
            <ListingMap item={item} />
            {canonicalCategory(item.category) === "plots" ? <PlotDetail item={item} /> : null}
            {canonicalCategory(item.category) === "rooms-houses" && dealOf(item) === "sale" ? <HomeSaleDetail item={item} /> : null}
            {canonicalCategory(item.category) === "rooms-houses" && dealOf(item) !== "sale" ? <PriceBreakdown item={item} /> : null}
            <div className="seller-card">
              <PosterName item={item} />
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              {specs.map((spec) => (
                <div key={spec.label} className="stat-pill">
                  <p className="stat-pill-label">{spec.label}</p>
                  <p className="stat-pill-value">{spec.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <SocialActions item={item} />
            </div>

            <div className="mt-6">
              <p className="detail-heading">Listing information</p>
              <p className="detail-copy whitespace-pre-wrap">
                {description || "No extra description."}
              </p>
              <ReportImpersonation targetType="listing" targetId={item.id} />
            </div>

            {item.category === "vifaa" && (
              <div className="mt-5">
                <label className="detail-qty-label">Quantity</label>
                <input
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  inputMode="numeric"
                  placeholder="1"
                  className="detail-qty w-full px-4 text-sm"
                />
              </div>
            )}
            {inContext && frozen && frozen.ids.length > 1 ? (
              <div className="more-rail">
                <p className="more-rail-label">{t("moreList")}</p>
                <div className="more-rail-scroller no-scrollbar">
                  {frozen.ids.map((rowId) => {
                    const row = peekListing(rowId);
                    const src = (row?.images || []).find(Boolean) || "";
                    const missing = frozen.missing.includes(rowId);
                    return (
                      <button
                        key={rowId}
                        type="button"
                        className={rowId === id ? "more-card is-on" : "more-card"}
                        aria-current={rowId === id ? "true" : undefined}
                        disabled={missing}
                        onClick={() => {
                          if (rowId === id || missing) return;
                          go(rowId, frozen.ids.indexOf(rowId) > frozen.ids.indexOf(id) ? 1 : -1);
                        }}
                      >
                        {src ? <img src={src} alt="" /> : <span>{(row?.title || "·").slice(0, 1)}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            </div>
          </motion.div>

          <DetailCtaBar>
            <div className="detail-cta-price">
              <strong>TZS {formatPrice(item.price)}</strong>
              <span>
                {canonicalCategory(item.category) === "rooms-houses" && dealOf(item) === "sale"
                  ? t("deal.saleTag")
                  : item.category === "vifaa"
                  ? listingUnit(item)
                    ? `/ ${unitLabel(listingUnit(item))}`
                    : ""
                  : periodLabel(item.period)}
              </span>
            </div>
            <div className="detail-cta-row">
              {callHref ? (
                <a href={callHref} className="detail-cta">
                  <Phone size={16} />
                  {t("cta.call")}
                </a>
              ) : (
                <Link
                  href={`/tuma-ombi?listing=${item.id}&title=${encodeURIComponent(item.title)}&category=${encodeURIComponent(item.category || "")}&qty=${encodeURIComponent(qty)}`}
                  className="detail-cta"
                >
                  <Send size={16} />
                  {t("cta.request")}
                </Link>
              )}
              <Link
                href={`/chat/${item.id}?title=${encodeURIComponent(item.title)}`}
                className={sent ? "detail-cta detail-cta-secondary is-sent" : "detail-cta detail-cta-secondary"}
                onClick={(event) => {
                  if (reduce || sent) return;
                  event.preventDefault();
                  setSent(true);
                  const href = `/chat/${item.id}?title=${encodeURIComponent(item.title)}`;
                  window.setTimeout(() => router.push(href), 1200);
                }}
              >
                {sent ? <Check size={16} /> : <Mail size={16} />}
                {sent ? t("cta.sent") : t("cta.message")}
              </Link>
            </div>
          </DetailCtaBar>
        </>
      )}
    </main>
  );
}
