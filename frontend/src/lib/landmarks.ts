import { distanceKm } from "./browse";

/** Places a short-stay guest asks about. Points come from OpenStreetMap (© contributors, ODbL), read 2027-01-01. */
export type ServiceKind = "airport" | "port" | "town" | "gov";
type Point = { lat: number; lng: number };
export type Landmark = Point & { kind: ServiceKind; en: string; sw: string };
export type NearbyService = Landmark & { km: number };

export const SERVICE_KINDS: ServiceKind[] = ["airport", "port", "town", "gov"];
/** Farther than this is not worth showing. People cross a region for a flight, not for an office. */
const SHOW_KM: Record<ServiceKind, number> = { airport: 80, port: 80, town: 30, gov: 30 };
/** What the "near ..." filters mean. The filter labels state the same numbers. */
export const NEAR_KM: Record<ServiceKind, number> = { airport: 10, port: 10, town: 5, gov: 5 };

const at = (kind: ServiceKind, lat: number, lng: number, en: string, sw: string): Landmark => ({ kind, lat, lng, en, sw });
const airport = (lat: number, lng: number, name: string) => at("airport", lat, lng, `${name} Airport`, `Uwanja wa ndege ${name}`);
const port = (lat: number, lng: number, name: string) => at("port", lat, lng, `${name} port`, `Bandari ya ${name}`);
const town = (lat: number, lng: number, name: string) => at("town", lat, lng, name, name);

export const LANDMARKS: Landmark[] = [
  airport(-6.2235, 39.2246, "Zanzibar (ZNZ)"),
  airport(-5.2576, 39.8115, "Pemba"),
  airport(-7.9173, 39.6685, "Mafia"),
  airport(-6.8741, 39.2065, "Dar es Salaam (JNIA)"),
  airport(-6.1701, 35.7566, "Dodoma"),
  airport(-3.368, 36.6243, "Arusha"),
  airport(-3.4284, 37.072, "Kilimanjaro (KIA)"),
  airport(-2.4467, 32.9354, "Mwanza"),
  airport(-8.921, 33.2741, "Songwe"),
  airport(-5.0948, 39.0713, "Tanga"),
  airport(-10.3414, 40.1798, "Mtwara"),
  airport(-9.8504, 39.7572, "Lindi"),
  airport(-10.6814, 35.5815, "Songea"),
  airport(-7.6707, 35.7515, "Iringa"),
  airport(-5.0774, 32.8324, "Tabora"),
  airport(-4.8864, 29.6708, "Kigoma"),
  airport(-1.3303, 31.819, "Bukoba"),
  airport(-1.5028, 33.802, "Musoma"),
  port(-6.1572, 39.1916, "Zanzibar"),
  port(-5.0636, 39.7169, "Wete"),
  port(-6.8208, 39.2889, "Dar es Salaam"),
  port(-5.0649, 39.1052, "Tanga"),
  port(-2.536, 32.9014, "Mwanza"),
  port(-1.3493, 31.816, "Bukoba"),
  port(-1.4954, 33.8185, "Musoma"),
  port(-4.8763, 29.6236, "Kigoma"),
  town(-6.1627, 39.1899, "Stone Town"),
  town(-5.7272, 39.2992, "Nungwi"),
  town(-6.2667, 39.5341, "Paje"),
  town(-5.244, 39.7685, "Chake Chake"),
  town(-5.0564, 39.728, "Wete"),
  town(-5.36, 39.6484, "Mkoani"),
  town(-7.9114, 39.6672, "Kilindoni"),
  town(-6.8197, 39.2749, "Kariakoo"),
  town(-6.8184, 39.2894, "Posta"),
  town(-6.7714, 39.221, "Mlimani City"),
  town(-6.4422, 38.9062, "Bagamoyo"),
  town(-3.3724, 36.6945, "Arusha"),
  town(-3.3486, 37.3435, "Moshi"),
  town(-6.1791, 35.7468, "Dodoma"),
  town(-2.52, 32.9, "Mwanza"),
  town(-8.9065, 33.4687, "Mbeya"),
  town(-6.8162, 37.6694, "Morogoro"),
  town(-10.2838, 40.1789, "Mtwara"),
  at("gov", -6.165, 39.188, "Zanzibar ministries", "Wizara za Zanzibar"),
  at("gov", -6.8158, 39.292, "Kivukoni ministries", "Wizara za Kivukoni"),
  at("gov", -6.1806, 35.7564, "National Assembly", "Bunge"),
  at("gov", -3.3697, 36.6952, "Arusha regional office", "Ofisi ya Mkoa wa Arusha"),
  at("gov", -5.0817, 39.0913, "Tanga regional office", "Ofisi ya Mkoa wa Tanga"),
  at("gov", -5.034, 32.8197, "Tabora regional office", "Ofisi ya Mkoa wa Tabora"),
  at("gov", -1.3376, 31.8168, "Kagera regional office", "Ofisi ya Mkoa wa Kagera"),
];

/** A straight line must not cross the sea, so each island only sees its own places. */
export function landmass({ lat, lng }: Point): "unguja" | "pemba" | "mafia" | "mainland" {
  if (lng > 39.1 && lat > -6.52 && lat < -5.7) return "unguja";
  if (lng > 39.5 && lat > -5.55 && lat < -4.8) return "pemba";
  if (lng > 39.55 && lat > -8.1 && lat < -7.6) return "mafia";
  return "mainland";
}

/** The closest place of each kind, in a straight line. */
export function nearbyServices(point: Point): NearbyService[] {
  const land = landmass(point);
  return SERVICE_KINDS.flatMap((kind) => {
    const best = LANDMARKS.filter((place) => place.kind === kind && landmass(place) === land)
      .map((place) => ({ ...place, km: distanceKm(point.lat, point.lng, place.lat, place.lng) }))
      .sort((a, b) => a.km - b.km)[0];
    return best && best.km <= SHOW_KM[kind] ? [best] : [];
  });
}

export function isNear(point: Point, kind: ServiceKind) {
  return nearbyServices(point).some((place) => place.kind === kind && place.km <= NEAR_KM[kind]);
}

export function kmText(km: number) {
  if (km < 1) return "< 1 km";
  return `≈ ${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/** Google Maps answers with the real road and travel time, which a straight line cannot. */
export function directionsUrl(from: Point, to: Point) {
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;
}
