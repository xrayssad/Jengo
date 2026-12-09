"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Search, X } from "lucide-react";
import Link from "next/link";
import ListingBrowse from "@/components/ListingBrowse";
import { SearchSkeleton } from "@/components/Skeletons";
import { CATEGORIES, canonicalCategory } from "@/lib/categories.config";
import { useI18n } from "@/lib/i18n";
import { useListings } from "@/lib/useListings";
import { PLANS_ENABLED } from "@/lib/productFlags";
import { looksLikePlanSearch } from "@/lib/plans/filters";
import { POST_ENTRY } from "@/lib/plans/copy";
import RamaniLinkCard from "@/components/plans/RamaniLinkCard";
import BackLink from "@/components/BackLink";

const filters = [
  { id: "", label: "All" },
  ...Object.values(CATEGORIES).map((item) => ({ id: item.id, label: item.en })),
];

function SearchInner() {
  const { t, lang } = useI18n();
  const search = useSearchParams();
  const initialQ = search.get("q") || "";
  const wanted = canonicalCategory(search.get("category"));
  const initialCat = filters.some((f) => f.id === wanted) ? wanted : "";
  const [query, setQuery] = useState(initialQ);
  const [debounced, setDebounced] = useState(initialQ.trim());
  const [category, setCategory] = useState(initialCat);
  const { items, loading, error, pending, stale, refresh } = useListings({
    status: "active",
    category: category || undefined,
    limit: 100,
  });

  useEffect(() => {
    setQuery(initialQ);
    setCategory(initialCat);
  }, [initialQ, initialCat]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <main className="min-h-screen pb-8" style={{ backgroundColor: "var(--paper)" }}>
      <header className="topbar">
        <div className="canvas px-5">
          <div className="flex items-center gap-3 mb-4">
            <BackLink href="/home" className="soft-icon-btn shrink-0" aria-label={t("back")}>
              <ArrowLeft size={18} strokeWidth={2.2} color="var(--ink)" />
            </BackLink>
            <h1 className="page-title">Search</h1>
          </div>
          <div className="search-field">
            <Search size={18} color="var(--mocha)" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search.placeholder")}
              aria-label={t("search.placeholder")}
              inputMode="search"
              enterKeyHint="search"
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="flex-1 bg-transparent text-[15px] outline-none"
              style={{ color: "var(--ink)" }}
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
                <X size={16} color="var(--mocha)" />
              </button>
            )}
          </div>
          <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar pb-1">
            {filters.map((f) => {
              const active = category === f.id;
              return (
                <button
                  key={f.id || "zote"}
                  type="button"
                  onClick={() => setCategory(f.id)}
                  className={active ? "filter-chip is-on" : "filter-chip"}
                  aria-pressed={active}
                >
                  {f.label}
                </button>
              );
            })}
            {PLANS_ENABLED ? (
              <Link href={debounced ? `/plans?q=${encodeURIComponent(debounced)}` : "/plans"} className="filter-chip">
                {lang === "sw" ? "Ramani" : "House plans"}
              </Link>
            ) : null}
          </div>
          {looksLikePlanSearch(debounced) ? (
            <div className="mt-3">
              <RamaniLinkCard href={`/plans?q=${encodeURIComponent(debounced)}`} title={POST_ENTRY.search} hint={POST_ENTRY.searchHint} />
            </div>
          ) : null}
        </div>
      </header>

      <div className="canvas px-4 pt-6">
        <ListingBrowse
          items={items}
          loading={loading}
          error={error}
          pending={pending}
          stale={stale}
          query={debounced}
          category={category}
          scope={category ? filters.find((item) => item.id === category)?.label || "" : ""}
          onQuery={setQuery}
          onClear={() => {
            setQuery("");
            setDebounced("");
            setCategory("");
          }}
          onRefresh={() => { void refresh(); }}
        />
      </div>
    </main>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen pb-8" style={{ backgroundColor: "var(--paper)" }}>
          <div className="canvas px-5 py-8">
            <SearchSkeleton />
          </div>
        </main>
      }
    >
      <SearchInner />
    </Suspense>
  );
}
