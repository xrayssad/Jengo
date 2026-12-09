"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Send, CheckCircle2 } from "lucide-react";
import JengoLoader from "@/components/JengoLoader";
import { createBooking, fetchListing, listingUnit, unitLabel, type Listing } from "@/lib/api";
import { rememberBooking } from "@/lib/mine";
import AppAlert, { AlertKind } from "@/components/AppAlert";
import AuthGate from "@/components/AuthGate";
import { MATERIALS_NOTE_KEY } from "@/lib/plans/orders";

/** A note left by "Omba bei ya vifaa" on a plan page, for materials listings only. */
function materialsNote(): string {
  try {
    return window.sessionStorage.getItem(MATERIALS_NOTE_KEY) || "";
  } catch {
    return "";
  }
}

function TumaOmbiForm() {
  const search = useSearchParams();
  const listingId = search.get("listing") || "";
  const title = search.get("title") || "Listing";
  const hintCat = search.get("category") || "";
  const backHref = listingId ? `/tangazo/${listingId}` : "/home";

  const [message, setMessage] = useState("");
  const [qty, setQty] = useState(search.get("qty") || "1");
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertKind, setAlertKind] = useState<AlertKind>("error");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMsg, setAlertMsg] = useState("");

  const showAlert = (kind: AlertKind, t: string, m?: string) => {
    setAlertKind(kind);
    setAlertTitle(t);
    setAlertMsg(m || "");
    setAlertOpen(true);
  };

  useEffect(() => {
    if (!listingId) return;
    let stop = false;
    (async () => {
      try {
        const data = await fetchListing(listingId);
        if (stop) return;
        setListing(data);
        const note = data.category === "vifaa" ? materialsNote() : "";
        if (note) setMessage((prev) => prev || note);
      } catch {}
    })();
    return () => {
      stop = true;
    };
  }, [listingId]);

  const isVifaa = listing?.category === "vifaa" || hintCat === "vifaa";
  const unit = listing ? listingUnit(listing) : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listingId) {
      showAlert("error", "Error", "This listing is unknown. Go back to the listing.");
      return;
    }
    const quantity = Number(qty);
    if (isVifaa && (qty.trim() === "" || Number.isNaN(quantity) || quantity <= 0)) {
      showAlert("error", "Enter quantity", "Enter the quantity you want.");
      return;
    }
    setLoading(true);
    try {
      await createBooking({
        listing_id: listingId,
        message: message.trim() || "I am interested in this listing.",
        ...(isVifaa ? { quantity } : {}),
      });
      if (message.trim() && message.trim() === materialsNote()) {
        try {
          window.sessionStorage.removeItem(MATERIALS_NOTE_KEY);
        } catch {}
      }
      rememberBooking({ listing_id: listingId, title, message: message.trim(), created_at: new Date().toISOString() });
      setDone(true);
    } catch (err) {
      showAlert(
        "error",
        "Could not send",
        err instanceof Error ? err.message : "Try again later."
      );
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: "var(--paper)" }}>
        <div className="sheet-pop sheet max-w-sm w-full text-center p-6">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ backgroundColor: "var(--ink)" }}
          >
            <CheckCircle2 size={32} color="var(--paper)" />
          </div>
          <h1 className="page-title mb-2">Request sent</h1>
          <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
            Your request about “{title}” was received.
          </p>
          <div className="space-y-3">
            <Link
              href={backHref}
              className="btn-primary block w-full py-3.5 text-sm"
            >
              Back to listing
            </Link>
            <Link
              href="/home"
              className="btn-secondary block w-full py-3 text-sm"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-10" style={{ backgroundColor: "var(--paper)" }}>
      <header className="topbar">
        <div className="canvas-read flex items-center gap-3 px-5">
          <Link href={backHref} className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="var(--ink)" />
          </Link>
          <div className="min-w-0">
            <h1 className="page-title">Send request</h1>
            <p className="page-note truncate">{title}</p>
          </div>
        </div>
      </header>

      <form onSubmit={submit} className="canvas-read px-5 pt-6">
      <div className="sheet rounded-[28px] p-5 space-y-5">
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Write a short message to the owner.
        </p>
        {isVifaa && (
          <label className="block">
            <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              Quantity{unit ? ` (${unitLabel(unit)})` : ""}
            </span>
            <input
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              inputMode="numeric"
              className="input-chocolate w-full mt-2 px-4 py-3.5 text-sm"
            />
            {listing?.stock != null && (
              <span className="block text-xs mt-1" style={{ color: "var(--mocha)" }}>Stock: {listing.stock}</span>
            )}
          </label>
        )}
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          placeholder="Example: Hello, is this still available?"
          className="input-chocolate w-full px-4 py-3.5 text-sm resize-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full flex items-center justify-center gap-2 py-4 text-sm"
          style={{ opacity: loading ? 0.7 : 1 }}
        >
          {loading ? <JengoLoader size={18} /> : <Send size={18} />}
          {loading ? "Sending..." : "Send request"}
        </button>
      </div>
      </form>

      <AppAlert
        open={alertOpen}
        kind={alertKind}
        title={alertTitle}
        message={alertMsg}
        onClose={() => setAlertOpen(false)}
      />
    </main>
  );
}

export default function TumaOmbiPage() {
  return (
    <Suspense fallback={
      <div className="canvas-read px-5 pt-8" aria-busy="true" aria-label="Loading" style={{ backgroundColor: "var(--paper)" }}>
        <span className="skel-bone block h-8 w-40 rounded-full" />
        <span className="skel-bone mt-4 block h-14 w-full rounded-[28px]" />
        <span className="skel-bone mt-3 block h-14 w-full rounded-[28px]" />
        <span className="skel-bone mt-3 block h-28 w-full rounded-[28px]" />
      </div>
    }>
      <AuthGate>
        <TumaOmbiForm />
      </AuthGate>
    </Suspense>
  );
}
