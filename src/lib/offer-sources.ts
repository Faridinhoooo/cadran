// Registre des sources d'offres, indépendant de tout réseau d'affiliation.
//
// Une offre porte sa source (offers.source). Le registre dit de quel type de source il s'agit et par quel réseau
// passerait un éventuel lien rémunéré. Règle fixe : le moteur de recommandation ne lit jamais ce registre, ni le
// réseau, ni une commission (vérifié par tests/offer-sources.test.ts) ; il sert seulement à l'affichage et à la
// transparence (« Comment PICKJUST se finance »).

export type SourceKind = "boutique_officielle" | "place_de_marche" | "flux_marchand";
export type Network = "aucun" | "ebay_partner_network" | "awin" | "kwanko" | "effinity" | "rakuten_advertising";

export interface OfferSource {
  label: string;
  kind: SourceKind;
  network: Network;
  /** Variable d'environnement du paramètre d'affiliation (absente = liens non rémunérés). */
  affiliateEnv?: string;
}

export const NETWORK_LABELS: Record<Network, string> = {
  aucun: "aucun", ebay_partner_network: "eBay Partner Network", awin: "Awin", kwanko: "Kwanko", effinity: "Effinity",
  rakuten_advertising: "Rakuten Advertising",
};

const SOURCES: Record<string, OfferSource> = {
  "apple-store-fr": { label: "Apple Store", kind: "boutique_officielle", network: "aucun" },
  "apple-refurb-fr": { label: "Apple — produits reconditionnés", kind: "boutique_officielle", network: "aucun" },
  "samsung-fr": { label: "Samsung Shop", kind: "boutique_officielle", network: "aucun" },
  "google-store-fr": { label: "Google Store", kind: "boutique_officielle", network: "aucun" },
  "ebay-fr": { label: "eBay (vendeurs professionnels)", kind: "place_de_marche", network: "ebay_partner_network", affiliateEnv: "EBAY_CAMPAIGN_ID" },
};

/** Flux marchands (MERCHANT_FEEDS) : le préfixe du nom de flux désigne le réseau (« awin-boulanger », « kwanko-x »…). */
const FEED_PREFIX: [RegExp, Network][] = [[/^awin/, "awin"], [/^kwanko/, "kwanko"], [/^effinity/, "effinity"], [/^rakuten/, "rakuten_advertising"]];

export function offerSource(id: string): OfferSource {
  if (SOURCES[id]) return SOURCES[id];
  const net = FEED_PREFIX.find(([re]) => re.test(id))?.[1];
  return { label: id, kind: "flux_marchand", network: net ?? "aucun" };
}

/** Le lien d'une source est-il rémunéré ? Seulement si son paramètre d'affiliation est configuré. */
export function isAffiliated(id: string, env: Record<string, string | undefined> = process.env): boolean {
  const s = offerSource(id);
  if (s.network === "aucun") return false;
  return s.affiliateEnv ? !!env[s.affiliateEnv]?.trim() : s.kind === "flux_marchand";
}
