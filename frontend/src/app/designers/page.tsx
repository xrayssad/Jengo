"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { ListingFeedSkeleton } from "@/components/Skeletons";
import DesignerRow from "@/components/plans/DesignerRow";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { fetchDesigners, type Designer } from "@/lib/plans/api";
import { REGIONS, SELLER_TYPES, SERVICES, UI } from "@/lib/plans/copy";
import "@/components/plans/plans.css";
import BackLink from "@/components/BackLink";

const TEXT = {
  note: { sw: "Wabunifu, wachoraji na wahandisi wanaojitangaza", en: "Architects, draftsmen and engineers" },
  any: { sw: "Wote", en: "All" },
  anyRegion: { sw: "Mikoa yote", en: "All regions" },
  verified: { sw: "Waliohakikiwa", en: "Verified" },
  none: { sw: "Hakuna wabunifu bado", en: "No designers yet" },
  join: { sw: "Jitangaze kama mbunifu", en: "List yourself as a designer" },
};

export default function DesignersPage() {
  const { c } = usePlansCopy();
  const [items, setItems] = useState<Designer[]>([]);
  const [loaded, setLoaded] = useState("");
  const [error, setError] = useState("");
  const [type, setType] = useState("");
  const [service, setService] = useState("");
  const [region, setRegion] = useState("");
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    let stop = false;
    const params = new URLSearchParams();
    if (type) params.set("seller_type", type);
    if (service) params.set("service", service);
    if (region) params.set("region", region);
    if (verified) params.set("verified", "true");
    const key = `?${params.toString()}`;
    fetchDesigners(params.toString())
      .then((res) => {
        if (!stop) {
          setItems(res.items || []);
          setError("");
        }
      })
      .catch((err) => {
        if (!stop) setError(err instanceof Error ? err.message : "");
      })
      .finally(() => {
        if (!stop) setLoaded(key);
      });
    return () => {
      stop = true;
    };
  }, [type, service, region, verified]);

  const current = new URLSearchParams();
  if (type) current.set("seller_type", type);
  if (service) current.set("service", service);
  if (region) current.set("region", region);
  if (verified) current.set("verified", "true");
  const loading = loaded !== `?${current.toString()}`;

  const chip = (on: boolean, label: string, onClick: () => void, key: string) => (
    <button key={key} type="button" className={on ? "filter-chip is-on" : "filter-chip"} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
      <header className="topbar">
        <div className="canvas flex items-center gap-3 px-4">
          <BackLink href="/home" className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="currentColor" />
          </BackLink>
          <div className="flex-1 min-w-0">
            <h1 className="page-title">{c(UI.designers)}</h1>
            <p className="page-note">{c(TEXT.note)}</p>
          </div>
        </div>
      </header>
      <div className="canvas px-4 pt-4 space-y-3">
        <div className="wizard-chips plan-chip-scroll" aria-label={c(UI.designers)}>
          {chip(!type, c(TEXT.any), () => setType(""), "all")}
          {Object.entries(SELLER_TYPES).map(([key, label]) => chip(type === key, c(label), () => setType(type === key ? "" : key), key))}
        </div>
        <div className="wizard-chips plan-chip-scroll">
          {chip(verified, c(TEXT.verified), () => setVerified((v) => !v), "verified")}
          {Object.entries(SERVICES).map(([key, label]) => chip(service === key, c(label), () => setService(service === key ? "" : key), key))}
        </div>
        <div className="wizard-chips plan-chip-scroll">
          {chip(!region, c(TEXT.anyRegion), () => setRegion(""), "any")}
          {REGIONS.map((name) => chip(region === name, name, () => setRegion(region === name ? "" : name), name))}
        </div>
        <Link href="/designers/me" className="btn-secondary flex items-center justify-center gap-2 w-full py-3 text-sm">
          <Users size={16} aria-hidden />
          {c(TEXT.join)}
        </Link>
        {loading && !items.length ? <ListingFeedSkeleton count={3} layout="list" /> : null}
        {!loading && error ? <p className="wizard-error">{error}</p> : null}
        {!loading && !error && !items.length ? <p className="text-center py-10" style={{ color: "var(--muted)" }}>{c(TEXT.none)}</p> : null}
        <div className="space-y-3">
          {items.map((designer) => (
            <DesignerRow key={designer.id} designer={designer} />
          ))}
        </div>
      </div>
    </main>
  );
}
