"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import BackLink from "@/components/BackLink";
import JengoLoader from "@/components/JengoLoader";
import NearbyServices from "@/components/NearbyServices";
import PlacePicker, { type PlaceValue } from "@/components/PlacePicker";
import { fetchListing, getAuthUser, setMyListingPin, type Listing } from "@/lib/api";
import { canMovePin, canonicalCategory } from "@/lib/categories.config";
import { inTanzania, publicMapIsApproximate } from "@/lib/geo";
import { useT } from "@/lib/i18n";
import { readFit } from "@/lib/pricing";

function PinForm({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const [item, setItem] = useState<Listing | null>(null);
  const [place, setPlace] = useState<PlaceValue | null>(null);
  const [exact, setExact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let stop = false;
    fetchListing(id)
      .then((row) => {
        if (stop) return;
        if (row.owner_id !== getAuthUser()?.user_id || !canMovePin(row.category)) throw new Error("not yours");
        setItem(row);
        setExact(Boolean(readFit(row).show_exact));
        setPlace({ location: row.location || "", city: row.city || "", lat: row.lat ?? null, lng: row.lng ?? null, confirmed: row.lat != null });
      })
      .catch(() => {
        if (!stop) setError(t("pin.missing"));
      });
    return () => {
      stop = true;
    };
  }, [id, t]);

  if (!item || !place) return error ? <p className="wizard-error">{error}</p> : <JengoLoader size={28} />;
  const { lat, lng } = place;
  const category = canonicalCategory(item.category);
  const blurs = publicMapIsApproximate(category, false, false);
  const ready = lat != null && lng != null && inTanzania(lat, lng) && place.confirmed;

  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await setMyListingPin(id, { lat, lng, ...(blurs ? { show_exact: exact } : {}) });
      router.replace(`/tangazo/${id}`);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("pin.failed"));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="detail-heading">{item.title}</p>
      <PlacePicker pin value={place} onChange={setPlace} />
      {blurs ? (
        <>
          <div className="wizard-toggle">
            <span>{t("geo.exactToggle")}</span>
            <button type="button" className={exact ? "wizard-switch is-on" : "wizard-switch"} aria-label={t("geo.exactToggle")} aria-pressed={exact} onClick={() => setExact((on) => !on)}>
              <i />
            </button>
          </div>
          {exact ? null : <p className="wizard-tip">{t("geo.approxNote")}</p>}
        </>
      ) : null}
      {category === "apartment_airbnb" && lat != null && lng != null ? <NearbyServices lat={lat} lng={lng} approximate={!exact} /> : null}
      {error ? <p className="wizard-error" role="alert">{error}</p> : null}
      <button type="button" className="btn-primary sheet-submit" disabled={!ready || busy} onClick={() => { void save(); }}>{t("pin.save")}</button>
    </div>
  );
}

function PinPage() {
  const t = useT();
  const id = useSearchParams().get("id") || "";
  return (
    <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
      <header className="topbar">
        <div className="canvas flex items-center gap-3 px-4">
          <BackLink href="/mypost" className="soft-icon-btn shrink-0" aria-label={t("back")}>
            <ArrowLeft size={18} />
          </BackLink>
          <h1 className="page-title">{t("pin.add")}</h1>
        </div>
      </header>
      <div className="canvas px-4 pt-6">{id ? <PinForm key={id} id={id} /> : <p className="wizard-error">{t("pin.missing")}</p>}</div>
    </main>
  );
}

export default function Page() {
  return (
    <AuthGate>
      <Suspense fallback={null}>
        <PinPage />
      </Suspense>
    </AuthGate>
  );
}
