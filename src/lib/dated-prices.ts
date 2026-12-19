/**
 * Prix datés : derniers relevés réels d'une variante, conservés après l'expiration de l'offre (étape 3).
 *
 * Deux dimensions distinctes :
 *  - la PROVENANCE (collecteur de boutique officielle, API, flux, relevé manuel, historique attribué) ;
 *  - la FRAÎCHEUR, qui ne dépend que de la date d'observation effective (jamais de la date d'import).
 *
 * Une offre « actuelle » reste une offre récente validée (OFFER_MAX_AGE_DAYS, moteur vérifié). Un prix daté n'est
 * JAMAIS une offre commerciale actuelle : il n'alimente ni le meilleur prix du jour, ni les alertes de baisse, ni le
 * suivi, et ne garantit pas le budget. Il peut participer au podium avec la mention « à vérifier ».
 *
 * Module pur (aucun accès disque) : testé par tests/prix-dates.test.ts.
 */
import type { Condition } from "./engine";

/** Délais métier (jours, configurables). La borne du moteur vérifié reste OFFER_MAX_AGE_DAYS (3 jours, engine.ts). */
export const DATED_RULES = {
  /** Un relevé de plus de 3 jours n'est plus une offre actuelle (même borne que isFresh). */
  verifiedMaxDays: 3,
  /** À partir de 15 jours : le relevé entre dans la file de renouvellement. */
  renewFromDays: 15,
  /** À partir de 20 jours : renouvellement prioritaire. */
  renewUrgentFromDays: 20,
  /** Jusqu'à 30 jours inclus : montant daté affichable et admissible au podium (à vérifier). Au-delà : historique. */
  displayMaxDays: 30,
} as const;

export type ObservationMethod = "collecteur" | "api" | "flux" | "manuel" | "historique";
/** Nature du prix : seul le prix comptant accessible à tous est comparé. */
export type OfferType = "comptant" | "conditionnel" | "reprise" | "forfait" | "coupon";
export type StockState = "en_stock" | "rupture" | "inconnu";

/** Un relevé de prix tel qu'il est conservé (data/sources/releves-prix.json). */
export interface PriceObservation {
  id: string;
  modelId: string;
  storageGb: number;
  ramGb?: number | null;
  variantLabel?: string | null;
  condition: Condition;
  grade?: string | null;
  /** Vendeur réel (pas la plateforme). */
  seller: string;
  platform?: string | null;
  /** Adresse précise de la page vérifiée. */
  url: string;
  country: string;
  currency: string;
  /** Prix TTC affiché. */
  price: number;
  /** Livraison : null = inconnue (distincte de 0). */
  shipping: number | null;
  /** Frais obligatoires : null = inconnus (distincts de 0). */
  mandatoryFees: number | null;
  stock: StockState;
  offerType: OfferType;
  /** Conditions commerciales écrites (texte), null = aucune. */
  conditions?: string | null;
  /** Fin de validité d'une promotion (AAAA-MM-JJ), si annoncée. */
  validUntil?: string | null;
  /** Date et heure du constat (ISO 8601) : seule date qui compte pour la fraîcheur. */
  observedAt: string;
  /** Date d'enregistrement dans PickJust (jamais utilisée pour la fraîcheur). */
  importedAt: string;
  method: ObservationMethod;
  /** Identifiant de la source dans data/sources/sources-prix.json. */
  sourceId: string;
  /** Preuve de vérification : comment le prix a été lu (page lue, relevé du collecteur, commit de l'historique…). */
  proof: string;
  /** Variante contrôlée (capacité et état certains) ; « incertaine » = jamais au podium. */
  variantCheck: "ok" | "incertaine";
  lot?: string | null;
}

export type ReuseStatus = "approuvee" | "en_attente" | "refusee";
export interface PriceSource {
  id: string;
  label: string;
  kind: "boutique_officielle" | "revendeur" | "place_de_marche" | "flux_marchand" | "api";
  reuse: ReuseStatus;
  /** Ce qui fonde le statut (décision humaine, usage déjà publié…). Le logiciel ne conclut jamais seul. */
  basis: string;
  conditions: string;
  scope: string;
  frequency: string;
  reviewedAt: string | null;
}

/** Prix daté retenu pour une variante et un état, prêt pour le moteur (jamais une offre actuelle). */
export interface DatedPrice {
  id: string;
  configId: string;
  condition: Condition;
  seller: string;
  url: string;
  price: number;
  shipping: number;
  mandatoryFees: number;
  /** Coût total constaté, frais obligatoires et livraison inclus. */
  amount: number;
  observedAt: string;
  sourceId: string;
  method: ObservationMethod;
}

export type Freshness = "actuel" | "date" | "historique" | "futur";
export type RenewLevel = "aucun" | "a_renouveler" | "prioritaire" | "hors_delai";

const DAY = 864e5;
/** Âge en jours décimaux entre l'observation et maintenant (borne exacte : comparée aux délais en jours). */
export function ageDays(observedAt: string, today: Date): number {
  return (today.getTime() - new Date(observedAt).getTime()) / DAY;
}

/** Fraîcheur d'un relevé, d'après sa seule date d'observation. */
export function freshness(observedAt: string, today: Date): Freshness {
  const age = ageDays(observedAt, today);
  if (!Number.isFinite(age)) return "historique";
  if (age < -1) return "futur";
  if (age <= DATED_RULES.verifiedMaxDays) return "actuel";
  if (age <= DATED_RULES.displayMaxDays) return "date";
  return "historique";
}

/** Niveau de renouvellement : 15 jours → à renouveler, 20 jours → prioritaire, au-delà de 30 → hors délai. */
export function renewLevel(observedAt: string, today: Date): RenewLevel {
  const age = ageDays(observedAt, today);
  if (age > DATED_RULES.displayMaxDays) return "hors_delai";
  if (age >= DATED_RULES.renewUrgentFromDays) return "prioritaire";
  if (age >= DATED_RULES.renewFromDays) return "a_renouveler";
  return "aucun";
}

/** Total constaté (prix + livraison + frais obligatoires) ; null si un frais est inconnu. */
export function observedTotal(o: Pick<PriceObservation, "price" | "shipping" | "mandatoryFees">): number | null {
  if (o.shipping === null || o.mandatoryFees === null) return null;
  return Math.round((o.price + o.shipping + o.mandatoryFees) * 100) / 100;
}

/** Raison d'écarter un relevé du podium daté (null = exploitable). */
export function rejectReason(o: PriceObservation, today: Date, approved: ReadonlySet<string>): string | null {
  if (!approved.has(o.sourceId)) return "source non approuvée";
  if (o.variantCheck !== "ok") return "variante incertaine";
  if (o.currency !== "EUR" || o.country !== "FR") return "hors France ou hors euro";
  if (o.offerType !== "comptant") return `prix ${o.offerType}`;
  if (o.conditions) return "prix soumis à conditions";
  if (o.validUntil && o.validUntil < today.toISOString().slice(0, 10)) return "promotion terminée";
  if (o.stock === "rupture") return "rupture chez le vendeur";
  if (observedTotal(o) === null) return "total incomplet (frais inconnus)";
  if (!o.url || !/^https:\/\//.test(o.url)) return "lien vérifiable absent";
  if (!Number.isFinite(Date.parse(o.observedAt))) return "date d'observation invalide";
  return null;
}

/**
 * Prix daté admissible pour UNE variante et UN état, à la date du jour :
 *  - pour chaque vendeur, seul son DERNIER relevé compte (un relevé plus récent contredit les anciens : rupture,
 *    hausse, condition) — jamais le minimum de l'historique ;
 *  - ce dernier relevé doit avoir plus de 3 jours (sinon c'est une offre actuelle, traitée par le moteur vérifié)
 *    et au plus 30 jours inclus, et être exploitable (rejectReason) ;
 *  - parmi les vendeurs restants, le total le plus bas (chacun étant le dernier constat de son vendeur).
 * Le budget n'est PAS appliqué ici (voir datedWithinBudget) pour que l'appelant sache distinguer « hors budget ».
 */
export function latestDated(observations: PriceObservation[], today: Date, approved: ReadonlySet<string>): DatedPrice | null {
  const bySeller = new Map<string, PriceObservation>();
  for (const o of observations) {
    if (ageDays(o.observedAt, today) < -1) continue; // date dans le futur : ignorée
    const k = o.seller.trim().toLowerCase();
    const cur = bySeller.get(k);
    if (!cur || o.observedAt > cur.observedAt) bySeller.set(k, o);
  }
  let best: DatedPrice | null = null;
  for (const o of bySeller.values()) {
    if (freshness(o.observedAt, today) !== "date") continue;
    if (rejectReason(o, today, approved)) continue;
    const amount = observedTotal(o)!;
    if (!best || amount < best.amount || (amount === best.amount && o.observedAt > best.observedAt)) {
      best = {
        id: o.id, configId: `${o.modelId}-${o.storageGb}`, condition: o.condition, seller: o.seller, url: o.url, price: o.price,
        shipping: o.shipping!, mandatoryFees: o.mandatoryFees!, amount, observedAt: o.observedAt, sourceId: o.sourceId, method: o.method,
      };
    }
  }
  return best;
}

/** Le total constaté respectait-il le plafond ? (Ne garantit rien aujourd'hui : c'est un constat daté.) */
export function datedWithinBudget(d: DatedPrice, budget: number): boolean {
  return Math.round(d.amount * 100) <= Math.round(budget * 100);
}

/** Libellés imposés (section 3, point 4) : identiques sur mobile et ordinateur, sans clic. */
export const DATED_LABELS = {
  lastSeen: (dateFr: string, amount: string) => `Dernier prix relevé le ${dateFr} : ${amount}`,
  /** Sous un montant déjà affiché en grand : la date seule, sans répéter le montant. */
  lastSeenDate: (dateFr: string) => `Dernier prix relevé le ${dateFr}`,
  verify: "Prix et disponibilité à vérifier",
  button: "Vérifier le prix",
  noneToday: "Aucune offre vérifiée aujourd'hui",
  unknown: "Prix inconnu",
} as const;

/** Mentions interdites sur une carte à prix daté (vérifiées par les tests). */
export const DATED_FORBIDDEN = [/dans ton budget/i, /sous ton budget/i, /\bdès\b/i, /en stock/i, /\béconomise[sz]?\b/i, /moins cher/i] as const;
