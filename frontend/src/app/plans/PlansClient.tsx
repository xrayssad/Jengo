"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Bookmark, Columns3, Ruler, Search, ShoppingBag, SlidersHorizontal, Users, PencilRuler, FileText } from "lucide-react";
import SheetSelect from "@/components/SheetSelect";
import { ListingFeedSkeleton } from "@/components/Skeletons";
import PlanCard from "@/components/plans/PlanCard";
import PlanFiltersSheet from "@/components/plans/PlanFiltersSheet";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { fetchDesigners, fetchPlans, type Plan } from "@/lib/plans/api";
import { activeCount, fromQuery, SORTS, toQuery, type PlanFilters } from "@/lib/plans/filters";
import { EXTRA, ORDER, UI } from "@/lib/plans/copy";
import { afterSheet } from "@/lib/plans/afterSheet";
import "@/components/plans/plans.css";
import BackLink from "@/components/BackLink";

const SORT_COPY: Record<PlanFilters["sort"], { sw: string; en: string }> = {
  newest: { sw: "Mpya kwanza", en: "Newest" },
  price_asc: { sw: "Bei: ndogo kwanza", en: "Price: low to high" },
  price_desc: { sw: "Bei: kubwa kwanza", en: "Price: high to low" },
  area_asc: { sw: "Ukubwa: mdogo kwanza", en: "Size: small first" },
  area_desc: { sw: "Ukubwa: mkubwa kwanza", en: "Size: large first" },
  views: { sw: "Zilizotazamwa zaidi", en: "Most viewed" },
};

/** A sheet adds a history entry. Write the URL only after that entry is gone, or Back would restore old filters. */

export default function PlansClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { c } = usePlansCopy();
  const filters = useMemo(() => fromQuery(new URLSearchParams(params?.toString() || "")), [params]);
  const query = toQuery(filters);
  const [items, setItems] = useState<Plan[]>([]);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState<string | null>(null);
  const loading = loaded !== query;
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState(filters.q);
  const typing = useRef<number | null>(null);
  // The designer directory link shows only when the directory has someone in it.
  const [hasDesigners, setHasDesigners] = useState(false);
  useEffect(() => {
    let stop = false;
    fetchDesigners()
      .then((res) => {
        if (!stop) setHasDesigners(Boolean(res.items?.length));
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    let stop = false;
    fetchPlans(query)
      .then((res) => {
        if (stop) return;
        setItems(res.items || []);
        setTotal(res.total || 0);
        setError("");
      })
      .catch((err) => {
        if (!stop) setError(err instanceof Error ? err.message : "");
      })
      .finally(() => {
        if (!stop) setLoaded(query);
      });
    return () => {
      stop = true;
    };
  }, [query]);

  const apply = (next: PlanFilters) => {
    const qs = toQuery(next);
    router.replace(qs ? `/plans?${qs}` : "/plans", { scroll: false });
  };

  const onText = (value: string) => {
    setText(value);
    if (typing.current) window.clearTimeout(typing.current);
    typing.current = window.setTimeout(() => apply({ ...filters, q: value }), 350);
  };

  const count = activeCount(filters);
  return (
    <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
      <header className="topbar">
        <div className="canvas flex items-center gap-3 px-4">
          <BackLink href="/home" className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="currentColor" />
          </BackLink>
          <div className="flex-1 min-w-0">
            <h1 className="page-title">{c(UI.tileLong)}</h1>
            <p className="page-note">{c(UI.listNote)}</p>
          </div>
        </div>
      </header>

      <div className="canvas px-4 pt-4 space-y-3">
        <label className="plan-search">
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={text}
            placeholder={c(UI.search)}
            aria-label={c(UI.search)}
            onChange={(e) => onText(e.target.value)}
            enterKeyHint="search"
          />
        </label>

        <div className="plan-toolbar">
          <button type="button" className={count ? "filter-chip is-on" : "filter-chip"} onClick={() => setSheet(true)} aria-haspopup="dialog">
            <SlidersHorizontal size={14} aria-hidden />
            {c(UI.filters)}
            {count ? <span className="plan-count">{count}</span> : null}
          </button>
          <div className="plan-sort">
            <SheetSelect
              value={filters.sort}
              title={c(UI.sort)}
              options={SORTS.map((key) => ({ value: key, label: c(SORT_COPY[key]) }))}
              onChange={(next) => afterSheet(() => apply({ ...filters, sort: next as PlanFilters["sort"] }))}
            />
          </div>
        </div>

        <nav className={hasDesigners ? "plan-shortcuts" : "plan-shortcuts is-two"} aria-label={c(UI.tileLong)}>
          <Link href="/plans/request" className="plan-shortcut">
            <PencilRuler size={18} aria-hidden />
            <span>{c(UI.request)}</span>
          </Link>
          {hasDesigners ? (
            <Link href="/designers" className="plan-shortcut">
              <Users size={18} aria-hidden />
              <span>{c(UI.designers)}</span>
            </Link>
          ) : null}
          <Link href="/plans/mine" className="plan-shortcut">
            <FileText size={18} aria-hidden />
            <span>{c(UI.sell)}</span>
          </Link>
        </nav>
        <nav className="plan-shortcuts is-quiet" aria-label={c(ORDER.mine)}>
          <Link href="/plans/orders" className="plan-shortcut">
            <ShoppingBag size={18} aria-hidden />
            <span>{c(ORDER.mine)}</span>
          </Link>
          <Link href="/plans/saved" className="plan-shortcut">
            <Bookmark size={18} aria-hidden />
            <span>{c(EXTRA.saved)}</span>
          </Link>
          <Link href="/plans/compare" className="plan-shortcut">
            <Columns3 size={18} aria-hidden />
            <span>{c(EXTRA.compare)}</span>
          </Link>
        </nav>

        {!loading && !error ? <p className="plan-fine">{c(UI.results, { n: total })}</p> : null}
        {loading && items.length === 0 ? <ListingFeedSkeleton count={4} /> : null}
        {!loading && error ? (
          <div className="text-center py-12">
            <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>{error}</p>
          </div>
        ) : null}
        {!loading && !error && items.length === 0 && !count && !text.trim() ? (
          <div className="plan-empty is-first">
            <Ruler size={28} color="var(--caramel)" aria-hidden />
            <div className="plan-empty-card">
              <p className="plan-empty-title">{c(EXTRA.emptySell)}</p>
              <p className="plan-fine">{c(EXTRA.emptySellNote)}</p>
              <Link href="/plans/new" className="btn-primary inline-flex px-5 py-3 text-sm">{c(EXTRA.emptySell)}</Link>
            </div>
            <div className="plan-empty-card">
              <p className="plan-empty-title">{c(UI.request)}</p>
              <p className="plan-fine">{c(EXTRA.emptyRequestNote)}</p>
              <Link href="/plans/request" className="btn-secondary inline-flex px-5 py-3 text-sm">{c(UI.request)}</Link>
            </div>
          </div>
        ) : null}
        {!loading && !error && items.length === 0 && (count || text.trim()) ? (
          <div className="text-center py-12">
            <Ruler size={28} color="var(--caramel)" className="mx-auto mb-3" />
            <p className="text-lg font-bold" style={{ color: "var(--ink)" }}>{c(UI.none)}</p>
            <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>{c(UI.noneHint)}</p>
            <Link href="/plans/request" className="btn-primary inline-flex mt-4 px-5 py-3 text-sm">{c(UI.request)}</Link>
          </div>
        ) : null}
        {items.length > 0 ? (
          <div className="listing-grid plan-grid" aria-busy={loading}>
            {items.map((plan, index) => (
              <PlanCard key={plan.id} plan={plan} index={index} />
            ))}
          </div>
        ) : null}
      </div>

      {sheet ? (
      <PlanFiltersSheet
        open={sheet}
        value={filters}
        onClose={() => setSheet(false)}
        onApply={(next) => {
          setSheet(false);
          afterSheet(() => apply({ ...next, q: text }));
          if (window.history.state?.jengoSheet) window.history.back();
        }}
      />
      ) : null}
    </main>
  );
}
