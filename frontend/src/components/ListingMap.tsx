"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { getAuthUser, type Listing } from "@/lib/api";
import { APPROXIMATE_RADIUS_M, publicMapIsApproximate } from "@/lib/geo";
import { readFit } from "@/lib/pricing";
import { canMovePin, canonicalCategory } from "@/lib/categories.config";
import { useT } from "@/lib/i18n";
import NearbyServices from "./NearbyServices";

const MapPreview = dynamic(() => import("./MapPreview"), { ssr: false });

export default function ListingMap({ item }: { item: Listing }) {
  const t = useT();
  const fit = readFit(item);
  const me = getAuthUser();
  const owner = Boolean(me?.user_id && item.owner_id && me.user_id === item.owner_id);
  const pinLink = owner && canMovePin(item.category)
    ? <Link href={`/mypost/pin?id=${item.id}`} className="btn-secondary inline-flex items-center px-4 min-h-11 mt-3 text-sm">{t(item.lat == null ? "pin.add" : "pin.move")}</Link>
    : null;
  if (item.lat == null || item.lng == null) return pinLink;
  const approximate = publicMapIsApproximate(canonicalCategory(item.category), Boolean(fit.show_exact), owner);
  return (
    <div className="mt-4">
      <p className="detail-heading">{approximate ? t("geo.approxTitle") : t("geo.map")}</p>
      <div className="overflow-hidden" style={{ borderRadius: 18 }}>
        <MapPreview lat={item.lat} lng={item.lng} approximate={approximate} accuracyM={approximate ? APPROXIMATE_RADIUS_M : undefined} />
      </div>
      {approximate ? <p className="wizard-tip">{t("geo.approxGuest")}</p> : null}
      {pinLink}
      {canonicalCategory(item.category) === "apartment_airbnb" ? <NearbyServices lat={item.lat} lng={item.lng} approximate={approximate} /> : null}
    </div>
  );
}
