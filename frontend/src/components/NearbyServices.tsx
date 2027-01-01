"use client";

import { Landmark as Office, Plane, Ship, Store } from "lucide-react";
import { approximateCenter } from "@/lib/geo";
import { useI18n } from "@/lib/i18n";
import { directionsUrl, kmText, nearbyServices } from "@/lib/landmarks";

const ICON = { airport: Plane, port: Ship, town: Store, gov: Office };

/** `approximate` hides the exact pin here too: distances and links start from the blurred point. */
export default function NearbyServices({ lat, lng, approximate = false }: { lat: number; lng: number; approximate?: boolean }) {
  const { t, lang } = useI18n();
  const from = approximate ? approximateCenter(lat, lng) : { lat, lng };
  const places = nearbyServices(from);
  if (!places.length) return null;
  return (
    <section className="nearby" aria-label={t("nearby.title")}>
      <p className="detail-heading">{t("nearby.title")}</p>
      <ul>
        {places.map((place) => {
          const Icon = ICON[place.kind];
          return (
            <li key={place.kind}>
              <a href={directionsUrl(from, place)} target="_blank" rel="noreferrer">
                <Icon size={18} aria-hidden />
                <span>{lang === "sw" ? place.sw : place.en}<small>{t(`nearby.${place.kind}`)}</small></span>
                <b>{kmText(place.km)}</b>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="wizard-tip">{t("nearby.note")}</p>
    </section>
  );
}
