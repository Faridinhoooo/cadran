// Moteur de recommandation — fonctions pures, testables sans base de données.
//
// 1. Contraintes obligatoires : offre achetable, récente, coût total connu ≤ budget, état accepté,
//    système imposé, stockage minimum, eSIM, marques. Une donnée inconnue ne valide jamais une exigence.
// 2. Classement selon une priorité principale (65 %) et éventuellement une seconde (35 %).
// 3. L'explication est générée à partir des mêmes métriques que le classement.

import { securityDeadline, keepYearsVerdict, untilPhrase, type SupportRow, type Deadline } from "./support";
import { addEuros, withinCents } from "./money";
import { datedWithinBudget, latestDated, type DatedPrice, type PriceObservation } from "./dated-prices";
import { reviewSign, type PressReviews } from "./reviews";
import { PREMIUM_AUTO_FROM, PRIORITY_RANK_WEIGHTS, PROFILE_WEIGHT, RANGE_MARKS, RANGE_MIN_DISTINCT, RANGE_MIN_STRONG, SCALES, SIZE_TOLERANCE_IN, UNKNOWN_PROFILE, UNKNOWN_VALUE, USAGES_WEIGHT } from "./weights";
import { sizeClass, sizeDistance } from "./size";
export { sizeClass, SIZE_BOUNDS, SIZE_HELP } from "./size";

/** Un prix non revu depuis 3 jours sort des recommandations : relevé quotidien, une journée d'échec tolérée. */
export const OFFER_MAX_AGE_DAYS = 3;
/** Relevés conservés en base : déjà filtrés aux sources approuvées à l'import (scripts/prix). */
const ALL_APPROVED: ReadonlySet<string> = { has: () => true } as unknown as ReadonlySet<string>;
/** Rapport médian heures d'autonomie / mAh sur les fiches de l'étiquette énergie UE (39 modèles, novembre 2026). */
export const AUTONOMY_H_PER_MAH = 0.0103;

export type Condition = "neuf" | "reconditionne" | "occasion";
export type Priority = "photo" | "video" | "autonomie" | "fluidite" | "jeux" | "ecran" | "une_main" | "longevite" | "resistance" | "prix";
/** Usages déclarés (question 3) : préférences, n'excluent aucun modèle. */
export type UseCase = "photo" | "video" | "jeux" | "media" | "travail" | "appels";
export type OsChoice = "ios" | "android" | "any";

export const PRIORITY_LABELS: Record<Priority, string> = {
  photo: "l'appareil photo",
  video: "la qualité vidéo",
  autonomie: "l'autonomie",
  fluidite: "la fluidité",
  jeux: "les performances en jeu",
  ecran: "la qualité d'écran",
  resistance: "la résistance",
  une_main: "l'utilisation à une main",
  longevite: "la durée de suivi",
  prix: "le prix",
};

export const CONDITION_LABELS: Record<Condition, string> = {
  neuf: "Neuf",
  reconditionne: "Reconditionné",
  occasion: "Occasion",
};

export interface Answers {
  budget: number;
  conditions: Condition[];
  priorities: Priority[]; // 1 à 3, par ordre d'importance
  os: OsChoice;
  preferZoom?: boolean;
  preferOis?: boolean;
  keepYears?: number | null;
  minStorage?: number | null;
  esim?: boolean;
  /** 5G exigée (préférence) : seule une compatibilité 5G prouvée la satisfait, une donnée inconnue ne la valide pas. */
  need5g?: boolean;
  includeBrands?: string[];
  excludeBrands?: string[];
  /** Intensité d'utilisation au quotidien. */
  usage?: Usage | null;
  /** Taille d'écran préférée. */
  size?: SizePref | null;
  /** Pour qui est le téléphone (absent = pour soi). */
  forWho?: ForWho | null;
  /** Usages cochés (préférence). */
  usages?: UseCase[];
  /** Exigences indispensables : seule une donnée publiée positive les satisfait. */
  needWireless?: boolean;
  needWater?: boolean;
  /** Double SIM confirmée (deux SIM physiques, SIM + eSIM ou deux eSIM simultanées), sans exiger l'eSIM. */
  needDualSim?: boolean;
  /** Le format choisi (size) devient indispensable. */
  sizeStrict?: boolean;
  /** « Prix vérifiés uniquement » : le classement ignore les prix datés (à confirmer). */
  verifiedOnly?: boolean;
  /**
   * Intention de gamme (question budget) : « meilleur » (le meilleur dans le budget, sans préférence de gamme),
   * « haut » (haut de gamme uniquement), « eco » (économiser au maximum). Absent : réglage automatique
   * (préférence haut de gamme à partir de PREMIUM_AUTO_FROM €, sauf priorité prix).
   */
  range?: RangeChoice | null;
}

export type RangeChoice = "meilleur" | "haut" | "eco";

export type Usage = "leger" | "moyen" | "intensif";
export type { SizePref } from "./size";
import type { SizePref } from "./size";
export type ForWho = "enfant" | "senior";

/** Chiffre d'étanchéité de l'indice IP (IP68 → 8, IPX8 → 8, IP66/IP68 → 8) ; null si inconnu. */
export function waterDigit(ip: unknown): number | null {
  if (typeof ip !== "string") return null;
  const d = [...ip.matchAll(/IP[\dX](\d)/gi)].map((m) => Number(m[1]));
  return d.length ? Math.max(...d) : null;
}

export interface OfferLite {
  id: string;
  condition: Condition;
  seller: string;
  platform: string | null;
  price: number;
  mandatory_fees: number | null;
  shipping: number | null;
  available: boolean;
  checked_at: string;
  url: string;
  grade: string | null;
  battery_note: string | null;
  warranty: string | null;
  returns_policy: string | null;
  /** Champs de traçabilité (facultatifs pour les données de test). */
  stock?: string;
  shipping_status?: string;
  shipping_note?: string | null;
  capacity_status?: string;
  variant_check?: string | null;
  is_demo?: number | boolean;
  /** Devise du prix relevé (EUR attendu). */
  currency?: string;
  /**
   * Condition attachée au prix (« avec reprise », « avec forfait », « coupon », « nouveau client »). null = prix public
   * accessible à tous : seule cette base est comparée et recommandée, les conditions du visiteur étant inconnues.
   */
  price_conditions?: string | null;
}

export interface ConfigLite {
  id: string;
  storage_gb: number;
  ram_gb: number | null;
  offers: OfferLite[];
  /**
   * Relevés de prix conservés (sources approuvées), y compris expirés : servent UNIQUEMENT aux prix datés
   * (dated-prices.ts). Jamais lus comme offres actuelles.
   */
  observations?: PriceObservation[];
}

export interface CandidateModel {
  id: string;
  name: string;
  release_date?: string | null;
  brand_id: string;
  brand_name: string;
  os: "ios" | "android" | null;
  form_factor: string | null;
  image: string | null;
  specs: Record<string, unknown>;
  measured: Record<string, unknown>;
  /** Avis des tests publiés (verdict par aspect) ; absent = aucun test retenu. */
  reviews?: PressReviews;
  support: SupportRow | null;
  /** Compatibilité 5G établie par l'audit (« oui », « non », sinon inconnue). */
  net5g?: "oui" | "non" | null;
  configs: ConfigLite[];
}

export interface Entry {
  model: CandidateModel;
  config: ConfigLite;
  offer: OfferLite;
  total: number;
  /**
   * « verifie » (absent = verifie) : offre récente validée, seule source des prix actuels.
   * « date » : dernier relevé admissible (> 3 j, ≤ 30 j), à confirmer ; `offer` est alors une trace NON disponible
   * (available=false) construite depuis `dated`, pour qu'aucun calcul d'offre actuelle ne puisse la retenir.
   */
  kind?: PriceKindEntry;
  dated?: DatedPrice;
}

/** « verifie » : offre récente au total complet ; « frais » : offre récente, livraison inconnue (total non confirmé) ;
 *  « date » : dernier prix relevé de 3 à 30 jours (à confirmer). Trois natures distinctes, jamais mélangées. */
export type PriceKindEntry = "verifie" | "frais" | "date";
export const isDatedEntry = (e: { kind?: PriceKindEntry }) => e.kind === "date";

export interface Recommendation extends Entry {
  margin: number;
  score: number;
  norms: Partial<Record<Priority, number | null>>;
  security: Deadline;
  explanation: string[];
  /** Une phrase : pourquoi ce modèle ressort pour ces réponses. */
  why: string;
  advantages: string[];
  offerComparison: string | null;
}

export interface Blocker {
  criterion: "budget" | "stockage" | "systeme" | "etat" | "esim" | "5g" | "marques" | "offres" | "sans_fil" | "etanche" | "format" | "double_sim";
  message: string;
  suggestion: { label: string; patch: Partial<Answers> } | null;
}

/** Offre dont le prix affiché respecte le plafond mais dont certains frais sont inconnus. */
export interface VerifyCard {
  model: CandidateModel;
  config: ConfigLite;
  offer: OfferLite;
  /** Prix affiché + frais obligatoires connus (hors livraison inconnue). */
  shownPrice: number;
  /** Montant de frais supplémentaires que l'offre peut absorber en restant dans le budget (pas une estimation). */
  headroom: number;
  /** Ce qui reste à vérifier chez le vendeur. */
  toCheck: ("livraison" | "capacite")[];
  why: string;
}

export type Funnel = Record<
  "total" | "indisponible" | "perime" | "demo" | "variante" | "systeme" | "etat" | "stockage" | "esim" | "net5g" | "exigences" | "marques" | "hors_budget" | "a_verifier" | "confirmee",
  number
>;

export type Result =
  | { status: "ok"; picks: Recommendation[]; toVerify: VerifyCard[]; admissibleModels: number; funnel: Funnel }
  | { status: "aucun"; reason: "donnees" | "criteres"; blockers: Blocker[]; toVerify: VerifyCard[]; funnel: Funnel };

// ───────────── Offres ─────────────

/** Coût total : prix + frais obligatoires + livraison. Inconnu si l'un des deux frais est inconnu. */
export function offerTotal(o: Pick<OfferLite, "price" | "mandatory_fees" | "shipping"> & { capacity_status?: string }): number | null {
  // Un prix « à partir de » n'est le coût d'aucune variante précise : jamais un coût total confirmé.
  if (o.capacity_status === "prix_de_depart") return null;
  if (o.mandatory_fees === null || o.shipping === null) return null;
  return addEuros(o.price, o.mandatory_fees, o.shipping);
}

/** Offre active : disponible, en stock (ou stock non publié mais en vente), récente, réelle, variante cohérente. */
export function isFresh(o: Pick<OfferLite, "available" | "checked_at"> & Partial<OfferLite>, today: Date): boolean {
  if (!o.available || o.stock === "rupture" || o.is_demo || o.variant_check === "ecart") return false;
  if ((o.currency && o.currency !== "EUR") || o.price_conditions) return false;
  const age = (today.getTime() - new Date(o.checked_at).getTime()) / 864e5;
  return age >= -1 && age <= OFFER_MAX_AGE_DAYS;
}

/** « Disponible dans ton budget » : offre réelle, disponible, récente, coût total connu ≤ budget. */
export function availableWithinBudget(o: OfferLite, budget: number, today: Date): boolean {
  const t = offerTotal(o);
  return isFresh(o, today) && t !== null && withinCents(t, budget);
}

// ───────────── Contraintes ─────────────

type Constraint = "budget" | "etat" | "systeme" | "stockage" | "esim" | "5g" | "marques" | "sans_fil" | "etanche" | "format" | "double_sim";

/** Le format correspond-il, d'après une donnée publiée ? Inconnu = non (une donnée inconnue ne valide jamais une exigence). */
export function formatMatches(m: Pick<CandidateModel, "form_factor" | "specs">, size: SizePref): boolean {
  return sizeClass(m) === size;
}

/** Exigences liées au modèle (pas à l'offre). Renvoie la première exigence non satisfaite, sinon null. */
function modelBlock(model: CandidateModel, answers: Answers, skip: Set<Constraint>): Constraint | null {
  if (!skip.has("systeme") && answers.os !== "any" && model.os !== answers.os) return "systeme";
  if (!skip.has("esim") && answers.esim && model.specs.esim !== true) return "esim";
  if (!skip.has("5g") && answers.need5g && model.net5g !== "oui") return "5g";
  if (!skip.has("sans_fil") && answers.needWireless && model.specs.wireless !== true) return "sans_fil";
  if (!skip.has("double_sim") && answers.needDualSim && model.specs.dual_sim !== true) return "double_sim";
  if (!skip.has("etanche") && answers.needWater && (waterDigit(model.specs.ip) ?? 0) < 7) return "etanche";
  if (!skip.has("format") && answers.sizeStrict && answers.size && !formatMatches(model, answers.size)) return "format";
  if (!skip.has("marques")) {
    if (answers.includeBrands?.length && !answers.includeBrands.includes(model.brand_id)) return "marques";
    if (answers.excludeBrands?.includes(model.brand_id)) return "marques";
  }
  return null;
}

/** Le modèle respecte-t-il les exigences du visiteur qui ne dépendent pas d'une offre (système, marques, 5G, eSIM…) ? */
export function meetsModelRequirements(
  model: Pick<CandidateModel, "os" | "specs" | "net5g" | "form_factor" | "brand_id">,
  answers: Answers,
): boolean {
  return modelBlock(model as CandidateModel, answers, new Set()) === null;
}

export function admissibleEntries(answers: Answers, models: CandidateModel[], today: Date, ignore: Constraint[] = []): Entry[] {
  const skip = new Set(ignore);
  const out: Entry[] = [];
  for (const model of models) {
    if (modelBlock(model, answers, skip)) continue;
    for (const config of model.configs) {
      if (!skip.has("stockage") && answers.minStorage && config.storage_gb < answers.minStorage) continue;
      for (const offer of config.offers) {
        if (!isFresh(offer, today)) continue;
        if (!skip.has("etat") && !answers.conditions.includes(offer.condition)) continue;
        const total = offerTotal(offer);
        if (total === null) continue;
        if (!skip.has("budget") && !withinCents(total, answers.budget)) continue;
        out.push({ model, config, offer, total });
      }
    }
  }
  return out;
}

/**
 * Prix datés admissibles (étape 3) : pour chaque variante exacte et chaque état coché,
 *  1. s'il existe une offre RÉCENTE confirmée de cet état (même au-dessus du budget), c'est elle qui compte : la
 *     variante n'est jamais repêchée grâce à un prix passé plus bas ;
 *  2. sinon, le dernier relevé fiable de 3 à 30 jours inclus (dated-prices.ts : latestDated), si son total constaté,
 *     frais inclus, respectait le plafond.
 * L'entrée porte kind « date » et une trace d'offre non disponible : elle ne devient jamais une offre actuelle.
 */
export function datedEntries(answers: Answers, models: CandidateModel[], today: Date, ignore: Constraint[] = []): Entry[] {
  if (answers.verifiedOnly) return [];
  const skip = new Set(ignore);
  const out: Entry[] = [];
  for (const model of models) {
    if (modelBlock(model, answers, skip)) continue;
    for (const config of model.configs) {
      if (!config.observations?.length) continue;
      if (!skip.has("stockage") && answers.minStorage && config.storage_gb < answers.minStorage) continue;
      for (const condition of CONDITIONS_ALL) {
        if (!skip.has("etat") && !answers.conditions.includes(condition)) continue;
        if (config.offers.some((o) => o.condition === condition && isFresh(o, today))) continue;
        const d = latestDated(config.observations.filter((o) => o.condition === condition), today, ALL_APPROVED);
        if (!d) continue;
        if (!skip.has("budget") && !datedWithinBudget(d, answers.budget)) continue;
        out.push({ model, config, offer: datedTrace(d), total: d.amount, kind: "date", dated: d });
      }
    }
  }
  return out;
}

const CONDITIONS_ALL: Condition[] = ["neuf", "reconditionne", "occasion"];

/** Trace d'offre d'un prix daté : NON disponible, pour qu'aucun calcul d'offre actuelle ne la retienne. */
function datedTrace(d: DatedPrice): OfferLite {
  return {
    id: `date:${d.id}`, condition: d.condition, seller: d.seller, platform: null, price: d.price, mandatory_fees: d.mandatoryFees,
    shipping: d.shipping, available: false, checked_at: d.observedAt, url: d.url, grade: null, battery_note: null, warranty: null,
    returns_policy: null, stock: "inconnu", capacity_status: "confirmee", variant_check: "ok", currency: "EUR", price_conditions: null,
  };
}

// ───────────── Métriques ─────────────

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Critères photo et poids (somme 1). Jamais les mégapixels. */
export type PhotoKey = "zoom" | "ois" | "uw" | "chip";
/** Poids des avis des tests : face à l'équipement (somme 1), un verdict « très bon » ou « faible » pèse 0,35. */
export const REVIEW_PHOTO_WEIGHT = 0.35;
export const REVIEW_AUTONOMY_FACTOR = 0.15;
const ZOOM_WEIGHTS: Record<PhotoKey, number> = { zoom: 0.65, ois: 0.18, uw: 0.10, chip: 0.07 };
const PHOTO_WEIGHTS: Record<PhotoKey, number> = { zoom: 0.45, ois: 0.28, uw: 0.17, chip: 0.1 };
/** Part de l'avis des tests dans la note photo ou vidéo (0,35 / 1,35 : même rapport équipement/avis qu'avant). */
const REVIEW_SHARE = REVIEW_PHOTO_WEIGHT / (1 + REVIEW_PHOTO_WEIGHT);
/** Équipement (0..1) + avis des tests (très bon 1, neutre ou absent 0,5, faible 0) → note 0..1. */
function withReview(equipment: number, verdict: Parameters<typeof reviewSign>[0]): number {
  return (1 - REVIEW_SHARE) * equipment + REVIEW_SHARE * (0.5 + reviewSign(verdict) / 2);
}
/**
 * Format vidéo : la cadence compte autant que la définition (4K à 30 i/s devant le 1080p, à mi-chemin de la 4K à 60).
 * Poids : sans option, passer de 4K à 30 à 4K à 60 (0,45 × 0,5) pèse un peu plus que la stabilisation optique (0,2),
 * comme en 4.20.22 ; avec l'option « stabilisation », elle devient le premier élément (0,45).
 */
const VIDEO_CLASS_SCORE: Record<VideoClass, number> = { "4k60": 1, "4k30": 0.5, "1080p60": 0.35, "1080p": 0.2 };
const VIDEO_WEIGHTS = { res: 0.45, ois: 0.2, front: 0.1, chip: 0.25 };
const VIDEO_WEIGHTS_OIS = { res: 0.3, ois: 0.45, front: 0.07, chip: 0.18 };

/** Critères photo dont la valeur est connue (publiée, même si elle est « non ») pour ce modèle. */
export function photoKnown(s: Record<string, unknown>): Set<PhotoKey> {
  const k = new Set<PhotoKey>();
  const cams = typeof s.cameras === "string" && s.cameras.trim() !== "";
  if (num(s.optical_zoom) !== null || cams) k.add("zoom");
  if (typeof s.ois === "boolean") k.add("ois");
  if (cams) k.add("uw");
  if (num(s.chip_tier) !== null) k.add("chip");
  return k;
}

/**
 * Critères photo comparables : connus pour TOUS les modèles comparés qui ont des données photo.
 * Une donnée non publiée chez un concurrent ne doit pas avantager celui qui l'a publiée.
 */
export function photoMask(specsList: Record<string, unknown>[]): Set<PhotoKey> {
  const withData = specsList.filter((s) => num(s.optical_zoom) !== null || s.ois !== undefined || typeof s.cameras === "string");
  const all = Object.keys(PHOTO_WEIGHTS) as PhotoKey[];
  return new Set(all.filter((k) => withData.every((s) => photoKnown(s).has(k))));
}

export type TechnicalEntry = {
  model: Pick<CandidateModel, "specs" | "measured" | "reviews" | "support" | "form_factor">;
  config: Pick<ConfigLite, "ram_gb">;
  total: number | null;
};

export function rawMetric(p: Priority, e: TechnicalEntry, answers: Answers, today: Date, mask?: Set<PhotoKey>): number | null {
  const s = e.model.specs;
  switch (p) {
    case "photo": {
      const zoom = num(s.optical_zoom);
      const ois = s.ois;
      const cams = typeof s.cameras === "string" ? s.cameras : null;
      if (zoom === null && ois === undefined && cams === null) return null;
      // Téléobjectif annoncé sans grossissement publié : compté comme un zoom 2x (minimum d'un téléobjectif).
      const teleOnly = zoom === null && cams !== null && /t[ée]l[ée]objectif/i.test(cams);
      const zoomScore = teleOnly ? 0.5 : zoom === null ? 0 : zoom >= 5 ? 1 : zoom >= 3 ? 0.8 : zoom >= 2 ? 0.5 : 0;
      // Équipement annoncé : zoom optique, stabilisation, ultra grand-angle, puis gamme de la puce
      // (traitement d'image). Jamais les mégapixels. Les mêmes éléments sont cités dans l'explication (explain.ts).
      const parts: Record<PhotoKey, number> = {
        zoom: zoomScore, ois: ois === true ? 1 : 0, uw: cams && /ultra[ ‑-]*grand[ ‑-]*angle/i.test(cams) ? 1 : 0, chip: (num(s.chip_tier) ?? 0) / 5,
      };
      // Avec un masque (classement), seuls les critères connus chez tous les modèles comparés comptent.
      const weights = answers.preferZoom && (!mask || mask.has("zoom")) ? ZOOM_WEIGHTS : PHOTO_WEIGHTS;
      const equipment = (Object.keys(weights) as PhotoKey[]).filter((k) => !mask || mask.has(k)).reduce((t, k) => t + weights[k] * parts[k], 0);
      // Avis des tests publiés : corrige l'équipement annoncé (très bon +, faible −) ; sans test retenu ou avis partagés,
      // valeur neutre identique pour tous (ni bonus ni pénalité). Résultat sur une échelle fixe de 0 à 1.
      return withReview(equipment, e.model.reviews?.photo?.verdict);
    }
    case "autonomie": {
      // Heures d'autonomie selon l'étiquette énergie UE (protocole commun à toutes les marques). Sans fiche : estimation
      // d'après la capacité, avec le rapport médian heures/mAh observé sur les fiches EPREL (0,0103 h/mAh) minoré de 10 %
      // par prudence, pour qu'une estimation ne passe jamais devant une mesure équivalente.
      // Avis des tests publiés : ±15 % (autonomie réelle jugée très bonne ou faible par au moins deux tests).
      const press = 1 + REVIEW_AUTONOMY_FACTOR * reviewSign(e.model.reviews?.autonomie?.verdict);
      const measured = num(e.model.measured.autonomy_h);
      if (measured !== null) return measured * press;
      const mah = num(s.battery_mah);
      return mah === null ? null : mah * AUTONOMY_H_PER_MAH * 0.9 * press;
    }
    case "jeux": {
      // Indice jeux mesuré (sous-score GPU) si connu, sinon indice général, sinon niveau 1–5.
      const sc = num(s.chip_gaming) ?? num(s.chip_score);
      const tier = sc !== null ? sc / 20 : num(s.chip_tier);
      if (tier === null) return null;
      const hz = num(s.refresh_hz) ?? 60;
      const ram = e.config.ram_gb ?? num(s.ram_gb) ?? 0;
      return (tier / 5) * 0.75 + (hz >= 120 ? 0.15 : hz >= 90 ? 0.07 : 0) + (ram >= 12 ? 0.1 : ram >= 8 ? 0.06 : 0);
    }
    case "une_main": {
      const w = num(s.width_mm);
      const g = num(s.weight_g);
      if (w === null || g === null) return null;
      return clamp01((80 - w) / 12) * 0.6 + clamp01((240 - g) / 80) * 0.4;
    }
    case "longevite": {
      const d = securityDeadline(e.model.support, today);
      if (d.monthsLeft === null) return null;
      if (answers.keepYears) {
        const need = answers.keepYears * 12;
        return d.monthsLeft >= need ? 1 + d.monthsLeft / 1000 : (d.monthsLeft / need) * 0.8;
      }
      return d.monthsLeft;
    }
    case "video": {
      // Format annoncé (définition ET cadence : 4K à 60 > 4K à 30 > 1080p à 60 > 1080p), stabilisation optique,
      // caméra avant en 4K, gamme de la puce (traitement), puis avis des tests vidéo. La définition seule ne fait
      // jamais gagner : elle pèse moins de la moitié de l'équipement, et les tests corrigent l'équipement annoncé.
      const vc = videoClass(s);
      if (vc === null && typeof s.ois !== "boolean") return null;
      const w = answers.preferOis ? VIDEO_WEIGHTS_OIS : VIDEO_WEIGHTS;
      const res = vc === null ? 0 : VIDEO_CLASS_SCORE[vc];
      const front = typeof s.front_video === "string" && /\b4K\b/i.test(s.front_video) ? 1 : 0;
      const equipment = w.res * res + w.ois * (s.ois === true ? 1 : 0) + w.front * front + w.chip * ((num(s.chip_tier) ?? 0) / 5);
      return withReview(equipment, e.model.reviews?.video?.verdict);
    }
    case "fluidite": {
      // Puissance mesurée (indice PickJust) ou gamme de puce, écran rapide, mémoire vive. Puce inconnue : non évalué.
      const sc = num(s.chip_score) ?? (num(s.chip_tier) !== null ? num(s.chip_tier)! * 20 : null);
      if (sc === null) return null;
      const hz = num(s.refresh_hz) ?? 0;
      const ram = e.config.ram_gb ?? num(s.ram_gb) ?? 0;
      return (sc / 100) * 0.7 + (hz >= 120 ? 0.2 : hz >= 90 ? 0.1 : 0) + (ram >= 8 ? 0.1 : ram >= 6 ? 0.05 : 0);
    }
    case "ecran": {
      // Technologie de dalle et fréquence d'affichage publiées ; ce qui n'est pas publié ne rapporte rien.
      const tech = typeof s.screen_tech === "string" ? s.screen_tech : null;
      const hz = num(s.refresh_hz);
      if (tech === null && hz === null) return null;
      const panel = tech === null ? 0 : /OLED/i.test(tech) ? (/LTPO|ProMotion/i.test(tech) ? 0.65 : 0.55) : 0.2;
      return panel + (hz === null ? 0 : hz >= 120 ? 0.35 : hz >= 90 ? 0.2 : 0);
    }
    case "resistance": {
      // Étanchéité (indice IP) et, si publiée, classe de résistance aux chutes de l'étiquette UE. Indice IP inconnu : non évalué.
      const w = waterDigit(s.ip);
      if (w === null) return null;
      const water = w >= 8 ? 1 : w === 7 ? 0.85 : w >= 5 ? 0.5 : w === 4 ? 0.3 : 0.1;
      const drop = s.eu_drop_class === "A" ? 1 : s.eu_drop_class === "B" ? 0.66 : s.eu_drop_class === "C" ? 0.33 : 0;
      return water * 0.7 + drop * 0.3;
    }
    case "prix":
      return e.total === null ? null : -e.total;
  }
}

export function normalizeAll(values: (number | null)[]): (number | null)[] {
  const known = values.filter((v): v is number => v !== null);
  if (!known.length) return values.map(() => null);
  const min = Math.min(...known);
  const max = Math.max(...known);
  return values.map((v) => (v === null ? null : max === min ? 1 : (v - min) / (max - min)));
}

// ───────────── Classement ─────────────

/**
 * Qualité d'un modèle pour un critère, sur une ÉCHELLE FIXE de 0 à 1 (bornes dans weights.ts : SCALES), identique quel
 * que soit l'ensemble des candidats comparés. value = null : aucune donnée ni estimation. coverage dit d'où vient la
 * valeur : « mesure » (protocole commun : étiquette UE, indice de puissance mesuré, échéance de sécurité),
 * « fiche » (caractéristiques publiées), « estimation » (déduite d'une autre donnée, ex. capacité → autonomie),
 * « partielle » (une partie des sous-critères seulement est publiée ; les sous-critères inconnus comptent comme absents).
 */
export type Coverage = "mesure" | "fiche" | "estimation" | "partielle" | "inconnu";
export interface Quality { value: number | null; coverage: Coverage }

export function quality(p: Priority, e: TechnicalEntry, answers: Answers, today: Date): Quality {
  const s = e.model.specs;
  const raw = rawMetric(p, e, answers, today);
  if (raw === null) return { value: null, coverage: "inconnu" };
  switch (p) {
    case "autonomie": {
      const v = clamp01((raw - SCALES.autonomie.min) / (SCALES.autonomie.max - SCALES.autonomie.min));
      return { value: v, coverage: num(e.model.measured.autonomy_h) !== null ? "mesure" : "estimation" };
    }
    case "longevite": {
      const m = securityDeadline(e.model.support, today).monthsLeft!;
      const scaled = clamp01(m / SCALES.longevite.max);
      // Durée de conservation demandée : couvrir cette durée vaut au moins 0,8 ; au-delà, chaque mois compte encore un peu.
      const v = answers.keepYears ? (m >= answers.keepYears * 12 ? 0.8 + 0.2 * scaled : 0.8 * (m / (answers.keepYears * 12))) : scaled;
      return { value: v, coverage: "mesure" };
    }
    case "prix":
      return { value: e.total === null ? null : clamp01(1 - e.total / answers.budget), coverage: "mesure" };
    case "photo": {
      const k = photoKnown(s);
      return { value: clamp01(raw), coverage: k.size >= 3 ? "fiche" : "partielle" };
    }
    case "fluidite":
      return { value: clamp01(raw), coverage: num(s.chip_score) !== null ? "mesure" : "estimation" };
    case "jeux":
      return { value: clamp01(raw), coverage: num(s.chip_gaming) !== null ? "mesure" : "estimation" };
    default:
      return { value: clamp01(raw), coverage: "fiche" };
  }
}

/** Valeur retenue dans le score : la qualité connue, sinon la valeur prudente du critère (UNKNOWN_VALUE, weights.ts). */
export function scoredValue(p: Priority, q: Quality): number {
  return q.value ?? UNKNOWN_VALUE[p];
}

/** Ce qui alimente chaque poids effectif, pour la trace et les explications. */
export type WeightSource = "priorite" | "usage" | "intensite" | "pour" | "economie";
export interface EffectiveWeights {
  /** Poids de chaque qualité dans le score (priorités + précisions secondaires sans recouvrement). */
  quality: Partial<Record<Priority, number>>;
  /** D'où vient chaque poids. */
  sources: Partial<Record<Priority, WeightSource[]>>;
  /** Parts du profil qui ne sont pas des qualités : taille souhaitée, durée de conservation, lisibilité (senior). */
  profile: { taille?: number; duree?: number; lisible?: number };
  /** Précisions ignorées parce que déjà couvertes par une priorité (aucune double contribution). */
  covered: { from: WeightSource; quality: Priority }[];
}

/**
 * Poids effectifs : partent de l'ordre des priorités (PRIORITY_RANK_WEIGHTS). Les usages cochés, l'intensité et
 * « pour qui » ajoutent seulement les qualités qui ne sont PAS déjà demandées (une qualité ne contribue qu'une fois).
 * - besoins secondaires : USAGES_WEIGHT réparti à parts égales sur les qualités nouvelles qu'apportent les usages,
 *   l'intensité « intensif » (fluidité, autonomie) et « pour qui » (enfant : résistance ; senior : autonomie) ;
 *   « appels » n'apporte plus de part prix, « usage léger » et « pour un enfant » plus de bonus de prix ;
 * - profil : PROFILE_WEIGHT réparti sur les parts qui ne sont pas des qualités (taille, durée, lisibilité).
 * Le mode économie (gamme « eco ») ne crée aucun poids : il trie par prix les offres qui satisfont la priorité
 * principale (rank), départage transparent plutôt que bonus caché.
 */
export function effectiveWeights(answers: Answers): EffectiveWeights {
  const out: EffectiveWeights = { quality: {}, sources: {}, profile: {}, covered: [] };
  const add = (q: Priority, w: number, from: WeightSource) => {
    out.quality[q] = (out.quality[q] ?? 0) + w;
    (out.sources[q] ??= []).push(from);
  };
  const prios = answers.priorities.slice(0, 3);
  const rw = PRIORITY_RANK_WEIGHTS[(prios.length || 1) as 1 | 2 | 3];
  prios.forEach((p, k) => add(p, rw[k], "priorite"));
  const taken = new Set<Priority>(prios);
  const fresh = (list: Priority[], from: WeightSource) => {
    const keep: Priority[] = [];
    for (const q of new Set(list)) {
      if (taken.has(q)) out.covered.push({ from, quality: q });
      else keep.push(q);
    }
    return keep;
  };

  // Besoins secondaires (usages cochés, intensité, « pour qui ») : USAGES_WEIGHT réparti à parts égales sur les
  // qualités NOUVELLES qu'ils apportent ; une qualité déjà demandée en priorité ne reçoit rien de plus.
  const secondary: { q: Priority; from: WeightSource }[] = [];
  const push = (list: Priority[], from: WeightSource) => {
    for (const q of fresh(list, from)) if (!secondary.some((x) => x.q === q)) secondary.push({ q, from });
  };
  push((answers.usages ?? []).flatMap((u) => USAGE_METRICS[u]), "usage");
  if (answers.usage === "intensif") push(["fluidite", "autonomie"], "intensite");
  if (answers.forWho === "enfant") push(["resistance"], "pour");
  if (answers.forWho === "senior") push(["autonomie"], "pour");
  secondary.forEach(({ q, from }) => add(q, USAGES_WEIGHT / secondary.length, from));

  // Profil hors qualités : taille souhaitée, durée de conservation, lisibilité (senior), PROFILE_WEIGHT à parts égales.
  const parts: ("taille" | "duree" | "lisible")[] = [];
  if (answers.size) parts.push("taille");
  if (answers.keepYears && !taken.has("longevite")) parts.push("duree");
  if (answers.forWho === "senior") parts.push("lisible");
  for (const k of parts) out.profile[k] = PROFILE_WEIGHT / parts.length;
  return out;
}

/**
 * Parts du profil qui ne sont pas des qualités : taille souhaitée (même classification que le filtre : sizeClass),
 * durée de conservation, lisibilité pour un senior. Une donnée inconnue vaut UNKNOWN_PROFILE (prudent, pas neutre).
 */
export function profileFit(e: TechnicalEntry, answers: Answers, today: Date): { fit: number; parts: Partial<Record<"taille" | "duree" | "lisible", number>> } {
  const parts: Partial<Record<"taille" | "duree" | "lisible", number>> = {};
  if (answers.size) {
    const d = sizeDistance(e.model, answers.size);
    // Dans le format : 1. Hors format : décroît sur SIZE_TOLERANCE_IN pouces. Pliable ≠ écran classique : 0. Inconnu : prudent.
    parts.taille = d === null ? (sizeClass(e.model) === null ? UNKNOWN_PROFILE : 0) : clamp01(1 - d / SIZE_TOLERANCE_IN);
  }
  if (answers.keepYears && !answers.priorities.includes("longevite")) {
    const d = securityDeadline(e.model.support, today);
    // Échéance connue : part couverte. Durée seule annoncée couvrant la durée souhaitée : crédit modéré (0,75).
    parts.duree = d.monthsLeft !== null ? clamp01(d.monthsLeft / (answers.keepYears * 12))
      : d.announcedYears && d.announcedYears >= answers.keepYears ? 0.75 : UNKNOWN_PROFILE;
  }
  if (answers.forWho === "senior") {
    const inch = sizeClass(e.model) === "pliable" ? null : num(e.model.specs.screen_in);
    parts.lisible = inch === null ? UNKNOWN_PROFILE : clamp01((inch - 6.0) / 0.6);
  }
  const vals = Object.values(parts);
  return { fit: vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0, parts };
}

/** Contributions au score, pour expliquer ce qui départage deux modèles. */
export interface ScoreParts {
  /** Priorités choisies (pondérées). */
  priorities: number;
  usages: number;
  /** Taille, intensité d'usage, durée de conservation. */
  profile: number;
}

/** Vidéo 4K à 60 images par seconde ou plus, annoncée (« 4K à 30/60 fps », « 4K jusqu'à 120 i/s »). */
function rates4k(specs: Record<string, unknown>): number[] {
  const v = typeof specs.video === "string" ? specs.video : "";
  return v.split(/(?=\b(?:[248]K|1080p|720p|Full HD|FHD|HD)\b)|;/i)
    .filter(segment => /^4K\b/i.test(segment))
    .flatMap(segment => [...segment.matchAll(/(\d+)\s*(?:fps|ips|i\/s|images)/gi)].map(m => Number(m[1])));
}

export function video4k60(specs: Record<string, unknown>): boolean {
  return rates4k(specs).some(r => r >= 60);
}

export type VideoClass = "4k60" | "4k30" | "1080p60" | "1080p";
/**
 * Meilleure définition et cadence annoncées par la caméra arrière. 8K annoncé sans cadence 4K : compté 4K à 30 i/s
 * (un capteur 8K filme au moins en 4K). null : rien de publié. Ne dit rien de la qualité d'image, seulement du format.
 */
export function videoClass(specs: Record<string, unknown>): VideoClass | null {
  const v = typeof specs.video === "string" ? specs.video : "";
  if (!v.trim()) return null;
  if (video4k60(specs)) return "4k60";
  if (/\b[48]K\b|UHD|3\s?840/i.test(v)) return "4k30";
  const hd = v.split(/(?=\b(?:[248]K|1080p|720p|Full HD|FHD|HD)\b)|;/i).filter((x) => /^(1080p|Full HD|FHD)/i.test(x.trim()));
  if (hd.some((x) => [...x.matchAll(/(\d+)\s*(?:fps|ips|i\/s|images)/gi)].some((m) => Number(m[1]) >= 60))) return "1080p60";
  if (hd.length || /1080|1440|full hd|fhd|\b2(?:,5)?K\b/i.test(v)) return "1080p";
  return null;
}

/** Critères mesurés associés à chaque usage déclaré. */
export const USAGE_METRICS: Record<UseCase, Priority[]> = {
  // « appels » : l'autonomie seulement. Le prix n'est jamais une qualité implicite (priorité prix ou mode économie).
  photo: ["photo"], video: ["video"], jeux: ["jeux"], media: ["ecran", "autonomie"], travail: ["fluidite", "autonomie"], appels: ["autonomie"],
};

/** Score détaillé d'une entrée : contribution de chaque qualité et de chaque part du profil (somme = score). */
export interface Scored<E extends TechnicalEntry = Entry> {
  e: E;
  score: number;
  /** Qualité sur l'échelle fixe (null = inconnue) pour chaque critère pesé. */
  norms: Partial<Record<Priority, number | null>>;
  coverage: Partial<Record<Priority, Coverage>>;
  /** Points apportés par chaque qualité (poids effectif × valeur retenue). */
  contrib: Partial<Record<Priority | "taille" | "duree" | "lisible", number>>;
  parts: ScoreParts;
}

/** Calcule le score de chaque entrée, sans tri. Indépendant des autres candidats (aucune normalisation relative). */
export function scoreEntries<E extends TechnicalEntry>(answers: Answers, entries: E[], today: Date): Scored<E>[] {
  const w = effectiveWeights(answers);
  return entries.map((e) => {
    const norms: Scored["norms"] = {}, coverage: Scored["coverage"] = {}, contrib: Scored["contrib"] = {};
    const parts: ScoreParts = { priorities: 0, usages: 0, profile: 0 };
    for (const [p, weight] of Object.entries(w.quality) as [Priority, number][]) {
      const q = quality(p, e, answers, today);
      norms[p] = q.value; coverage[p] = q.coverage;
      const pts = weight * scoredValue(p, q);
      contrib[p] = pts;
      // Répartition par origine (pour l'affichage historique priorités / usages / profil).
      const src = w.sources[p]!;
      const prioShare = src.includes("priorite") ? PRIORITY_RANK_WEIGHTS[(answers.priorities.length || 1) as 1 | 2 | 3][answers.priorities.indexOf(p)] ?? 0 : 0;
      const prioPts = weight ? pts * (prioShare / weight) : 0;
      parts.priorities += prioPts;
      if (src.some((x) => x === "usage" || x === "economie")) parts.usages += pts - prioPts;
      else parts.profile += pts - prioPts;
    }
    const fit = profileFit(e, answers, today).parts;
    for (const k of ["taille", "duree", "lisible"] as const) {
      const share = w.profile[k];
      if (share === undefined) continue;
      const pts = share * (fit[k] ?? UNKNOWN_PROFILE);
      contrib[k] = pts;
      parts.profile += pts;
    }
    const score = parts.priorities + parts.usages + parts.profile;
    return { e, score, norms, coverage, contrib, parts };
  });
}

/** Totaux comparables d'abord : total complet, puis total non confirmé (livraison inconnue), puis prix daté. */
const kindRank = (x: { e: { kind?: PriceKindEntry } }) => (x.e.kind === "date" ? 2 : x.e.kind === "frais" ? 1 : 0);

export function rank(answers: Answers, entries: Entry[], today: Date) {
  const prios = answers.priorities.slice(0, 3);
  let scored = scoreEntries(answers, entries, today);

  if (rangeMode(answers) === "eco" && prios[0] !== "prix") {
    // Économiser au maximum : l'offre la moins chère parmi celles qui satisfont la priorité principale (au moins la
    // moitié de l'échelle fixe). Si aucune ne la satisfait, classement normal (la page le signale).
    // Prix datés : jamais un « moins cher » ; les offres vérifiées passent devant (kindRank).
    const ok = scored.filter((x) => (x.norms[prios[0]] ?? 0) >= 0.5);
    const rest = scored.filter((x) => !ok.includes(x)).sort((a, b) => b.score - a.score || kindRank(a) - kindRank(b) || a.e.total - b.e.total);
    scored = ok.length ? [...ok.sort((a, b) => kindRank(a) - kindRank(b) || a.e.total - b.e.total || b.score - a.score || b.e.config.storage_gb - a.e.config.storage_gb), ...rest] : scored.sort((a, b) => b.score - a.score || kindRank(a) - kindRank(b) || a.e.total - b.e.total);
  } else if (prios[0] === "prix") {
    // Le plafond n'est pas un montant à dépenser : l'offre la moins chère qui satisfait le besoin secondaire.
    const second = prios[1];
    let pool = scored;
    if (second) {
      // « Satisfait le besoin » : au moins la moitié de l'échelle fixe du critère (donnée inconnue : non prouvé).
      const ok = scored.filter((x) => (x.norms[second] ?? 0) >= 0.5);
      if (ok.length) pool = ok;
    }
    // Prix daté : jamais classé comme le moins cher ; les offres vérifiées d'abord (kindRank), puis par prix.
    scored = [...pool].sort((a, b) => kindRank(a) - kindRank(b) || a.e.total - b.e.total || b.score - a.score || b.e.config.storage_gb - a.e.config.storage_gb);
  } else {
    // À score et prix égaux, la plus grande capacité passe devant (ex. 256 et 512 Go affichés au même prix).
    // À pertinence égale, l'offre vérifiée passe devant le prix daté ; puis le moins cher, puis la plus grande capacité.
    // L'ancienneté d'un relevé ne change jamais la qualité technique (aucune pénalité sur le score).
    scored.sort((a, b) => b.score - a.score || kindRank(a) - kindRank(b) || a.e.total - b.e.total || b.e.config.storage_gb - a.e.config.storage_gb);
  }

  // Une seule ligne par modèle : sa meilleure offre (déjà en tête après le tri).
  const seen = new Set<string>();
  return scored.filter((x) => (seen.has(x.e.model.id) ? false : (seen.add(x.e.model.id), true)));
}

// ───────────── Explications ─────────────

const euros = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} €`;
const storageLabel = (gb: number) => (gb === 0 ? "capacité selon l'offre" : gb >= 1024 ? `${gb / 1024} To` : `${gb} Go`);

function photoFeatures(s: Record<string, unknown>): string[] {
  const f: string[] = [];
  const z = num(s.optical_zoom);
  if (z && z > 1) f.push(`un téléobjectif ${z}x`);
  if (s.ois === true) f.push("une stabilisation optique");
  if (typeof s.cameras === "string" && /ultra[ ‑-]*grand[ ‑-]*angle/i.test(s.cameras)) f.push("un ultra grand-angle");
  return f;
}

function joinFr(parts: string[]) {
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`;
}

export function decisiveSentence(p: Priority, e: Entry, answers: Answers, today: Date): string {
  const s = e.model.specs;
  switch (p) {
    case "photo": {
      const f = photoFeatures(s);
      return f.length
        ? `Pour tes photos, il réunit ${joinFr(f)}. Ce sont des caractéristiques annoncées par le fabricant, pas un test indépendant.`
        : "Les caractéristiques photo de ce modèle ne sont pas renseignées : ce point n'a pas pu être comparé.";
    }
    case "autonomie": {
      const m = num(e.model.measured.autonomy_h);
      if (m !== null) return `Il tient ${String(m).replace(".", ",")} h selon l'étiquette énergie européenne (protocole commun, valeur déclarée par le fabricant).`;
      const mah = num(s.battery_mah);
      const inch = num(s.screen_in);
      if (mah !== null && inch !== null)
        return `Sa batterie de ${mah} mAh pour un écran de ${String(inch).replace(".", ",")}″ est parmi les plus généreuses des modèles admissibles. Pas encore d'autonomie publiée sur l'étiquette énergie européenne : c'est une indication, pas une garantie.`;
      return "La capacité de sa batterie n'est pas publiée par le fabricant : son autonomie n'a pas pu être comparée.";
    }
    case "jeux": {
      const chip = typeof s.chip === "string" ? s.chip : null;
      const hz = num(s.refresh_hz);
      return chip
        ? `Pour les jeux, le classement tient compte de la puce ${chip}${hz && hz >= 120 ? ` et de l’écran ${hz} Hz` : ""}.`
        : "La puce de ce modèle n'est pas renseignée : ses performances en jeu n'ont pas pu être comparées.";
    }
    case "une_main": {
      const w = num(s.width_mm);
      const g = num(s.weight_g);
      return w !== null && g !== null
        ? `Avec ${String(w).replace(".", ",")} mm de large et ${String(g).replace(".", ",")} g, c'est l'un des plus faciles à tenir à une main parmi les modèles admissibles.`
        : "Ses dimensions ne sont pas renseignées : la prise en main n'a pas pu être comparée.";
    }
    case "longevite": {
      const d = securityDeadline(e.model.support, today);
      if (answers.keepYears) return keepYearsVerdict(answers.keepYears, d).text;
      if (d.state === "inconnue") return "Aucune date de fin des correctifs de sécurité n'est publiée pour ce modèle.";
      if (d.state !== "en_cours" && d.state !== "dernier_jour") return "Sa période garantie de correctifs de sécurité est terminée.";
      return `Ses correctifs de sécurité sont annoncés ${untilPhrase(d)}, soit encore ${d.remainingLabel} : le suivi le plus long des modèles admissibles.`;
    }
    case "video":
    case "fluidite":
    case "ecran":
    case "resistance":
      return `Il est parmi les mieux placés des modèles admissibles pour ${PRIORITY_LABELS[p]}, d'après les caractéristiques publiées.`;
    case "prix":
      return `C'est l'offre admissible la moins chère qui répond à tes critères.`;
  }
}

function priceSentence(e: Entry, budget: number): string {
  const margin = Math.round((budget - e.total) * 100) / 100;
  const cond = e.offer.condition === "neuf" ? "Neuf" : e.offer.condition === "reconditionne" ? "Reconditionné" : "D'occasion";
  return `${cond} chez ${e.offer.seller}, en ${storageLabel(e.config.storage_gb)}, à ${euros(e.total)} tout compris : ${
    margin === 0 ? "pile à ton plafond." : `il te reste ${euros(margin)} sous ton plafond.`
  }`;
}

function compromiseSentence(e: Entry, norms: Partial<Record<Priority, number | null>>, answers: Answers, today: Date): string | null {
  const second = answers.priorities[1];
  if (second && norms[second] === null) return `Compromis : le critère « ${PRIORITY_LABELS[second]} » n'a pas pu être évalué faute de donnée publiée.`;
  if (second && (norms[second] ?? 1) < 0.5) return `Compromis : il est moins bien placé que d'autres pour ${PRIORITY_LABELS[second]}.`;
  const d = securityDeadline(e.model.support, today);
  if (d.state === "inconnue" && !answers.priorities.includes("longevite"))
    return "Compromis : le fabricant ne publie pas de date de fin des correctifs de sécurité.";
  const g = num(e.model.specs.weight_g);
  if (g !== null && g >= 215 && !answers.priorities.includes("une_main")) return `Compromis : avec ${g} g, il est plutôt lourd.`;
  return null;
}

export function explain(e: Entry, norms: Partial<Record<Priority, number | null>>, answers: Answers, today: Date): string[] {
  const out = [decisiveSentence(answers.priorities[0], e, answers, today), priceSentence(e, answers.budget)];
  const c = compromiseSentence(e, norms, answers, today);
  if (c) out.push(c);
  return out;
}

/** Ce que la différence de prix apporte entre deux offres du même modèle. */
export function compareOffers(a: Entry, b: Entry): string | null {
  if (a.model.id !== b.model.id) return null;
  const diff = Math.round((b.total - a.total) * 100) / 100;
  if (diff === 0) return null;
  const [cheap, dear] = diff > 0 ? [a, b] : [b, a];
  const gains: string[] = [];
  if (dear.config.storage_gb > cheap.config.storage_gb) gains.push(`${storageLabel(dear.config.storage_gb)} de stockage au lieu de ${storageLabel(cheap.config.storage_gb)}`);
  if (dear.offer.condition === "neuf" && cheap.offer.condition !== "neuf") gains.push("un appareil neuf avec la garantie constructeur");
  if (dear.offer.battery_note && !cheap.offer.battery_note) gains.push(`une batterie documentée (${dear.offer.battery_note})`);
  if (dear.offer.warranty && !cheap.offer.warranty) gains.push(`une garantie annoncée (${dear.offer.warranty})`);
  const what = gains.length ? joinFr(gains) : "aucun avantage documenté";
  return `Pour ${euros(Math.abs(diff))} de plus, l'offre ${dear.offer.condition === "neuf" ? "neuve" : "reconditionnée"} chez ${dear.offer.seller} apporte ${what}. Le suivi logiciel est identique : il dépend du modèle, pas de l'état d'achat.`;
}

function advantagesOver(alt: Entry, first: Entry, altNorms: Partial<Record<Priority, number | null>>, firstNorms: Partial<Record<Priority, number | null>>, answers: Answers, today: Date): string[] {
  const out: string[] = [];
  const diff = first.total - alt.total;
  if (diff >= 30) out.push(`${euros(Math.round(diff))} de moins`);
  const da = securityDeadline(alt.model.support, today);
  const df = securityDeadline(first.model.support, today);
  if (da.monthsLeft !== null && (df.monthsLeft === null || da.monthsLeft - df.monthsLeft >= 12))
    out.push(df.monthsLeft === null ? "date de fin des correctifs publiée" : `${da.monthsLeft - df.monthsLeft} mois de correctifs en plus`);
  if (alt.config.storage_gb > first.config.storage_gb) out.push(`${storageLabel(alt.config.storage_gb)} de stockage`);
  for (const p of answers.priorities) {
    if (p === "prix" || p === "longevite") continue;
    const a = altNorms[p];
    const f = firstNorms[p];
    if (a != null && f != null && a - f > 0.15) out.push(`mieux placé pour ${PRIORITY_LABELS[p]}`);
  }
  return out;
}

// ───────────── Offres à vérifier (frais inconnus) ─────────────

/**
 * Minimum déjà connu : prix + tous les frais connus (frais obligatoires, livraison). Une livraison gratuite confirmée
 * compte 0 € ; une livraison inconnue n'est jamais supposée gratuite, elle reste « à vérifier ».
 */
export function shownPrice(o: Pick<OfferLite, "price" | "mandatory_fees"> & { shipping?: number | null }): number {
  return addEuros(o.price, o.mandatory_fees ?? 0, o.shipping ?? 0);
}

/** Comme admissibleEntries, mais sans exiger un coût total connu (le budget s'applique au coût total s'il est connu). */
function admissibleEntriesRaw(answers: Answers, models: CandidateModel[], today: Date, ignore: Constraint[]): Entry[] {
  const skip = new Set(ignore);
  const out: Entry[] = [];
  for (const model of models) {
    if (modelBlock(model, answers, skip)) continue;
    for (const config of model.configs) {
      if (!skip.has("stockage") && answers.minStorage && config.storage_gb < answers.minStorage) continue;
      for (const offer of config.offers) {
        if (!isFresh(offer, today)) continue;
        if (!skip.has("etat") && !answers.conditions.includes(offer.condition)) continue;
        const total = offerTotal(offer);
        if (total !== null && !skip.has("budget") && !withinCents(total, answers.budget)) continue;
        out.push({ model, config, offer, total: total ?? shownPrice(offer) });
      }
    }
  }
  return out;
}

/**
 * Offres actives qui respectent tous les critères et dont le PRIX AFFICHÉ (+ frais obligatoires connus)
 * respecte le plafond, mais dont le coût total est inconnu (livraison non publiée).
 */
export function verifyEntries(answers: Answers, models: CandidateModel[], today: Date, ignore: Constraint[] = []): Entry[] {
  return admissibleEntriesRaw(answers, models, today, ignore).filter(
    (e) => offerTotal(e.offer) === null && (ignore.includes("budget") || withinCents(shownPrice(e.offer), answers.budget)),
  ).map((e) => ({ ...e, kind: "frais" as const }));
}

/** Toute offre exploitable (confirmée ou à vérifier) pour ces critères. */
function anyEntries(answers: Answers, models: CandidateModel[], today: Date, ignore: Constraint[]): Entry[] {
  return [...admissibleEntries(answers, models, today, ignore), ...verifyEntries(answers, models, today, ignore)];
}

const COND_ADJ: Record<Condition, string> = { neuf: "neuf", reconditionne: "reconditionné", occasion: "d'occasion" };
const dec = (v: unknown) => String(v).replace(".", ",");

/** Une phrase : pourquoi ce modèle ressort pour les réponses données (mêmes métriques que le classement). */
export function whyOneLiner(e: Entry, answers: Answers, rankIndex: number, today: Date): string {
  const s = e.model.specs;
  const dated = e.kind === "date" && e.dated ? e.dated : null;
  const price = dated ? `dernier prix relevé le ${dated.observedAt.slice(8, 10)}/${dated.observedAt.slice(5, 7)} : ${euros(dated.amount)}, à vérifier` : euros(shownPrice(e.offer));
  const fallback = `Données insuffisantes pour évaluer ce critère. Vérifie ce point avant de choisir.`;
  switch (answers.priorities[0]) {
    case "prix":
      if (dated) return `Piste à vérifier : ${price}. Ce n'est pas une offre vérifiée aujourd'hui.`;
      return rankIndex === 0 && answers.priorities.length === 1
        ? `C'est le prix le plus bas parmi les offres qui respectent tes critères : ${price}.`
        : `Il fait partie des prix les plus bas pour tes critères (${price}).`;
    case "une_main":
      return num(s.width_mm) !== null && num(s.weight_g) !== null
        ? `Il ressort pour l'usage à une main : ${dec(s.width_mm)} mm de large et ${dec(s.weight_g)} g (données annoncées).`
        : fallback;
    case "autonomie":
      return num(e.model.measured.autonomy_h) !== null
        ? `Il ressort pour l'autonomie : ${String(e.model.measured.autonomy_h).replace(".", ",")} h selon l'étiquette énergie européenne.`
        : num(s.battery_mah) !== null ? `Il ressort pour l'autonomie avec une batterie annoncée de ${s.battery_mah} mAh (pas encore de mesure sur l'étiquette énergie).` : fallback;
    case "jeux":
      return typeof s.chip === "string" ? `Il ressort pour les jeux grâce à sa puce ${s.chip}.` : fallback;
    case "photo": {
      const z = num(s.optical_zoom);
      const f = [z && z > 1 ? `un téléobjectif ${z}x` : null, s.ois === true ? "une stabilisation optique" : null].filter(Boolean);
      if (f.length) return `Il ressort pour la photo avec ${f.join(" et ")} (caractéristiques annoncées).`;
      if (e.model.reviews?.photo) return "Le classement tient compte des avis photo de plusieurs tests indépendants.";
      return fallback;
    }
    case "longevite": {
      const d = securityDeadline(e.model.support, today);
      return d.state === "en_cours"
        ? `Il ressort pour la durée de suivi : correctifs annoncés ${untilPhrase(d)}.`
        : `Aucune échéance de correctifs n'est confirmée pour ce modèle : il ressort ici surtout pour son prix (${price}).`;
    }
    default:
      return e.model.specs && answers.priorities[0] ? `Il ressort pour ${PRIORITY_LABELS[answers.priorities[0]]} d'après les caractéristiques publiées (${price}).` : fallback;
  }
}

function toVerifyCards(answers: Answers, models: CandidateModel[], today: Date): VerifyCard[] {
  // Une carte par offre ; les doublons de coloris (même modèle, capacité, état, vendeur) gardent le prix le plus bas.
  const best = new Map<string, Entry>();
  for (const e of verifyEntries(answers, models, today)) {
    const k = `${e.model.id}|${e.config.id}|${e.offer.condition}|${e.offer.seller}`;
    const prev = best.get(k);
    if (!prev || shownPrice(e.offer) < shownPrice(prev.offer)) best.set(k, e);
  }
  const list = [...best.values()];
  if (answers.priorities[0] === "prix") list.sort((a, b) => shownPrice(a.offer) - shownPrice(b.offer));
  else {
    const order = rank(answers, list, today);
    const pos = new Map(order.map((x, i) => [x.e.model.id, i]));
    list.sort((a, b) => (pos.get(a.model.id) ?? 99) - (pos.get(b.model.id) ?? 99) || shownPrice(a.offer) - shownPrice(b.offer));
  }
  return list.map((e, i) => ({
    model: e.model, config: e.config, offer: e.offer, shownPrice: shownPrice(e.offer),
    headroom: addEuros(answers.budget, -shownPrice(e.offer)),
    toCheck: [
      ...(e.offer.shipping === null || e.offer.mandatory_fees === null ? (["livraison"] as const) : []),
      ...(e.offer.capacity_status === "prix_de_depart" ? (["capacite"] as const) : []),
    ],
    why: whyOneLiner(e, answers, i, today),
  }));
}

/** Comptage des offres éliminées, par raison (première raison rencontrée). */
export function offerFunnel(answers: Answers, models: CandidateModel[], today: Date): Funnel {
  const f: Funnel = { total: 0, indisponible: 0, perime: 0, demo: 0, variante: 0, systeme: 0, etat: 0, stockage: 0, esim: 0, net5g: 0, exigences: 0, marques: 0, hors_budget: 0, a_verifier: 0, confirmee: 0 };
  for (const m of models)
    for (const c of m.configs)
      for (const o of c.offers) {
        f.total++;
        if (o.is_demo) { f.demo++; continue; }
        if (!o.available || o.stock === "rupture") { f.indisponible++; continue; }
        if (o.variant_check === "ecart") { f.variante++; continue; }
        if (!isFresh(o, today)) { f.perime++; continue; }
        if (answers.os !== "any" && m.os !== answers.os) { f.systeme++; continue; }
        if (!answers.conditions.includes(o.condition)) { f.etat++; continue; }
        if (answers.minStorage && c.storage_gb < answers.minStorage) { f.stockage++; continue; }
        if (answers.esim && m.specs.esim !== true) { f.esim++; continue; }
        if (answers.need5g && m.net5g !== "oui") { f.net5g++; continue; }
        const extra = modelBlock(m, answers, new Set<Constraint>(["systeme", "esim", "5g", "marques"]));
        if (extra) { f.exigences++; continue; }
        if ((answers.includeBrands?.length && !answers.includeBrands.includes(m.brand_id)) || answers.excludeBrands?.includes(m.brand_id)) { f.marques++; continue; }
        const t = offerTotal(o);
        if (t !== null) {
          if (withinCents(t, answers.budget)) f.confirmee++;
          else f.hors_budget++;
        } else if (withinCents(shownPrice(o), answers.budget)) f.a_verifier++;
        else f.hors_budget++;
      }
  return f;
}

// ───────────── Point d'entrée ─────────────

export interface Choice {
  model: CandidateModel;
  config: ConfigLite;
  offer: OfferLite;
  /** Coût total si connu (frais inclus), sinon null : frais à vérifier. */
  total: number | null;
  shown: number;
  why: string;
  /** Choix ajouté pour proposer les deux systèmes quand la personne hésite (« les deux me vont »). */
  diversity?: "ios" | "android";
  /** L'offre est dans un état non coché (reconditionné ou occasion), proposée pour avoir un iPhone ou un Android. */
  otherCondition?: boolean;
  /** « date » : prix daté à confirmer (jamais une offre actuelle) ; absent ou « verifie » : offre récente validée. */
  kind?: PriceKindEntry;
  dated?: DatedPrice;
  /** Priorité prix ou économie sans aucune offre vérifiée : piste datée, jamais présentée comme « la moins chère ». */
  datedLead?: boolean;
  /** Détail du score de classement (mêmes critères que le tri). */
  parts?: ScoreParts;
  norms?: Partial<Record<Priority, number | null>>;
  /** Points apportés par chaque qualité et chaque part du profil (somme = score) : source des explications. */
  contrib?: Scored["contrib"];
  coverage?: Partial<Record<Priority, Coverage>>;
  score?: number;
}

// ───────────── Intention de gamme ─────────────

export type RangeMode = "meilleur" | "haut-exige" | "haut-auto" | "eco";

/** Mode de gamme effectif. Une priorité prix neutralise la préférence automatique (jamais un choix explicite). */
export function rangeMode(a: Answers): RangeMode {
  if (a.range === "haut") return "haut-exige";
  if (a.range === "eco") return "eco";
  if (a.range === "meilleur") return "meilleur";
  return a.budget >= PREMIUM_AUTO_FROM && !a.priorities.includes("prix") ? "haut-auto" : "meilleur";
}

export type RangeLevel = "haut" | "non" | "incertain";
const DISTINCT = new Set(["puce puissante", "téléobjectif stabilisé", "vidéo 4K à 60 i/s"]);
export interface RangeEvidence { level: RangeLevel; strengths: string[]; known: number }

/**
 * Gamme ACTUELLE d'un modèle, jugée sur des preuves de qualité, jamais sur la seule puce, le prix ou la marque.
 * Six repères (seuils dans RANGE_MARKS) : puissance mesurée, écran, photo (téléobjectif + stabilisation), vidéo 4K à
 * 60 i/s, endurance mesurée, suivi restant. Haut de gamme : au moins RANGE_MIN_STRONG repères atteints, dont
 * RANGE_MIN_DISTINCT parmi puissance, téléobjectif stabilisé et vidéo 4K à 60 i/s. Moins de
 * RANGE_MIN_STRONG repères connus sans atteindre le seuil : gamme incertaine (signalée, jamais validée).
 * Un ancien haut de gamme soldé reste haut de gamme s'il atteint encore les repères (le suivi restant en est un).
 */
export function rangeEvidence(m: Pick<CandidateModel, "specs" | "measured" | "support">, today: Date): RangeEvidence {
  const s = m.specs;
  const strengths: string[] = [];
  let known = 0, possible = 0;
  const mark = (isKnown: boolean, ok: boolean, label: string) => {
    if (!isKnown) { possible++; return; }
    known++;
    if (ok) strengths.push(label);
  };
  const sc = num(s.chip_score);
  mark(sc !== null, (sc ?? 0) >= RANGE_MARKS.chipScore, "puce puissante");
  const tech = typeof s.screen_tech === "string" ? s.screen_tech : null, hz = num(s.refresh_hz);
  mark(tech !== null && hz !== null, !!tech && /OLED/i.test(tech) && (hz ?? 0) >= RANGE_MARKS.refreshHz, "écran OLED 120 Hz");
  const zoom = num(s.optical_zoom);
  mark(zoom !== null && typeof s.ois === "boolean", (zoom ?? 0) >= RANGE_MARKS.opticalZoom && s.ois === true, "téléobjectif stabilisé");
  const vc = videoClass(s);
  mark(vc !== null, vc === "4k60", "vidéo 4K à 60 i/s");
  const h = num(m.measured.autonomy_h);
  mark(h !== null, (h ?? 0) >= RANGE_MARKS.autonomyH, "endurance mesurée élevée");
  const months = securityDeadline(m.support, today).monthsLeft;
  mark(months !== null, (months ?? 0) >= RANGE_MARKS.monthsLeft, "suivi long");
  // Repères distinctifs : l'écran OLED 120 Hz et le suivi long sont devenus courants en milieu de gamme ; il faut aussi
  // au moins RANGE_MIN_DISTINCT repères parmi puissance, téléobjectif stabilisé et vidéo 4K à 60 i/s.
  const distinct = strengths.filter((x) => DISTINCT.has(x)).length;
  const distinctUnknown = [sc === null, zoom === null || typeof s.ois !== "boolean", vc === null].filter(Boolean).length;
  const level: RangeLevel = strengths.length >= RANGE_MIN_STRONG && distinct >= RANGE_MIN_DISTINCT ? "haut"
    : strengths.length + possible >= RANGE_MIN_STRONG && distinct + distinctUnknown >= RANGE_MIN_DISTINCT ? "incertain" : "non";
  return { level, strengths, known };
}

/**
 * Les 3 téléphones proposés : trois modèles différents, classés selon les priorités et le profil, parmi les offres
 * confirmées (frais inclus) et celles dont le prix affiché respecte le budget (frais à vérifier).
 */
export function topChoices(answers: Answers, models: CandidateModel[], today: Date, count = 3): Choice[] {
  // Écarter les prix incomplets avant la normalisation, uniquement si ce modèle
  // dispose déjà d'une offre admissible dont les frais sont connus.
  const confirmed = admissibleEntries(answers, models, today);
  const confirmedIds = new Set(confirmed.map(e => e.model.id));
  // Intention de gamme appliquée AVANT le classement : le tri par prix (priorité prix) se fait parmi les admissibles.
  // Prix datés (à confirmer) : mêmes contraintes techniques, même gamme (rangeFilter s'applique à tous), jamais une
  // variante dont une offre récente existe. « Prix vérifiés uniquement » les retire (datedEntries).
  const dated = datedEntries(answers, models, today);
  // « Prix vérifiés uniquement » : total obligatoire connu ET récent. Les offres à livraison inconnue en sont exclues.
  const unconfirmed = answers.verifiedOnly ? [] : verifyEntries(answers, models, today).filter(e => !confirmedIds.has(e.model.id));
  const entries = rangeFilter(answers, [...confirmed, ...unconfirmed, ...dated], today);
  if (!entries.length) return [];
  const ranked = rank(answers, entries, today);
  const pick = (x: (typeof ranked)[number], i: number, extra: Partial<Choice> = {}): Choice => ({
    model: x.e.model, config: x.e.config, offer: x.e.offer,
    total: offerTotal(x.e.offer), shown: shownPrice(x.e.offer), kind: x.e.kind ?? "verifie", ...(x.e.dated ? { dated: x.e.dated } : {}),
    why: whyOneLiner(x.e, answers, i, today), parts: x.parts, norms: x.norms, contrib: x.contrib, coverage: x.coverage, score: x.score, ...extra,
  });
  const out = ranked.slice(0, count).map((x, i) => pick(x, i));

  // « Peu importe » : au moins un iPhone et au moins un Android parmi les choix, si c'est possible avec les MÊMES
  // critères (budget, état, exigences) : aucun critère n'est assoupli automatiquement.
  if (answers.os === "any" && count >= 2) {
    for (const sys of ["ios", "android"] as const) {
      if (out.some((c) => c.model.os === sys)) continue;
      const alt = ranked.find((x) => x.e.model.os === sys);
      const other = false;
      if (!alt) continue;
      // Remplace le dernier choix de l'autre système (on garde le n°1 tel quel).
      const replaceAt = out.length < count ? out.length : [...out.keys()].reverse().find((i) => i > 0 && out.filter((c) => c.model.os === out[i].model.os).length > 1) ?? out.length - 1;
      out[replaceAt] = pick(alt, replaceAt, { diversity: sys, otherCondition: other });
    }
  }
  // Priorité prix ou économie sans AUCUN total confirmé (seulement des prix datés ou des livraisons inconnues) :
  // pistes à vérifier, aucun gagnant économique (les totaux ne sont pas comparables).
  const priceMode = answers.priorities[0] === "prix" || rangeMode(answers) === "eco";
  if (priceMode && out.length && ranked.every((x) => x.e.kind === "date" || x.e.kind === "frais")) for (const c of out) c.datedLead = true;
  return out;
}

/**
 * Applique l'intention de gamme aux offres admissibles (avant le classement) :
 * - haut-exige : seuls les modèles dont le haut de gamme est prouvé (rangeEvidence « haut ») restent ; aucun → liste vide ;
 * - haut-auto : s'il existe au moins un haut de gamme prouvé, le podium s'y limite (podium réduit à 1 ou 2 si besoin) ;
 *   sinon le classement est inchangé (la page le signale) ;
 * - eco et meilleur : classement inchangé ici (le tri économie est fait par rank()).
 */
export function rangeFilter<T extends { model: Pick<CandidateModel, "specs" | "measured" | "support"> }>(answers: Answers, entries: T[], today: Date): T[] {
  const mode = rangeMode(answers);
  if (mode !== "haut-exige" && mode !== "haut-auto") return entries;
  const premium = entries.filter((x) => rangeEvidence(x.model, today).level === "haut");
  return mode === "haut-exige" || premium.length ? premium : entries;
}

/**
 * Économies possibles, à présenter À PART du podium haut de gamme : meilleurs modèles hors haut de gamme, moins chers
 * que le moins cher du podium, classés avec les mêmes critères (au plus 2). Vide hors des modes haut de gamme.
 */
export function rangeSavings(answers: Answers, models: CandidateModel[], today: Date, podium: Choice[], count = 2): Choice[] {
  const mode = rangeMode(answers);
  if ((mode !== "haut-exige" && mode !== "haut-auto") || !podium.length) return [];
  const ids = new Set(podium.map((c) => c.model.id));
  const cheapest = Math.min(...podium.map((c) => c.total ?? c.shown));
  if (!podium.every((c) => rangeEvidence(c.model, today).level === "haut")) return [];
  // Aucune économie hypothétique : seules des offres vérifiées, comparées à un podium dont le moins cher est vérifié.
  return topChoices({ ...answers, range: "meilleur", verifiedOnly: true }, models, today, 12)
    .filter((c) => !ids.has(c.model.id) && rangeEvidence(c.model, today).level !== "haut" && (c.total ?? c.shown) < cheapest)
    .slice(0, count);
}

export function recommend(answers: Answers, models: CandidateModel[], today: Date): Result {
  // « Prix vérifiés uniquement » s'applique aussi au détail et aux compteurs : aucune offre à total non confirmé.
  const rawFunnel = offerFunnel(answers, models, today);
  const funnel = answers.verifiedOnly ? { ...rawFunnel, a_verifier: 0 } : rawFunnel;
  const entries = admissibleEntries(answers, models, today);
  const toVerify = answers.verifiedOnly ? [] : toVerifyCards(answers, models, today);
  if (!entries.length) {
    if (toVerify.length) return { status: "ok", picks: [], toVerify, admissibleModels: new Set(toVerify.map((v) => v.model.id)).size, funnel };
    const active = funnel.total - funnel.indisponible - funnel.perime - funnel.demo - funnel.variante;
    return { status: "aucun", reason: active === 0 ? "donnees" : "criteres", blockers: active === 0 ? [] : diagnose(answers, models, today), toVerify: [], funnel };
  }

  const ranked = rank(answers, entries, today);
  const [top, ...rest] = ranked;
  const mk = (x: (typeof ranked)[number], advantages: string[], i: number): Recommendation => ({
    ...x.e,
    margin: Math.round((answers.budget - x.e.total) * 100) / 100,
    score: x.score,
    norms: x.norms,
    security: securityDeadline(x.e.model.support, today),
    explanation: explain(x.e, x.norms, answers, today),
    why: whyOneLiner(x.e, answers, i, today),
    advantages,
    offerComparison: null,
  });

  const first = mk(top, [], 0);
  // Autre offre admissible du même modèle (autre capacité ou autre état) : expliquer l'écart de prix.
  const sibling = entries
    .filter((e) => e.model.id === top.e.model.id && e.offer.id !== top.e.offer.id)
    .sort((a, b) => Math.abs(a.total - top.e.total) - Math.abs(b.total - top.e.total))[0];
  if (sibling) first.offerComparison = compareOffers(top.e, sibling);

  const alternatives: Recommendation[] = [];
  for (const x of rest) {
    if (alternatives.length >= 2) break;
    const adv = advantagesOver(x.e, top.e, x.norms, top.norms, answers, today);
    if (adv.length) alternatives.push(mk(x, adv, alternatives.length + 1));
  }
  const distinct = new Set([...ranked.map((x) => x.e.model.id), ...toVerify.map((v) => v.model.id)]);
  return { status: "ok", picks: [first, ...alternatives], toVerify, admissibleModels: distinct.size, funnel };
}

export function diagnose(answers: Answers, models: CandidateModel[], today: Date): Blocker[] {
  const blockers: Blocker[] = [];
  // Critères d'abord : ce sont des choix que la personne peut assouplir.
  if (answers.minStorage) {
    const r = anyEntries(answers, models, today, ["stockage"]).filter((e) => e.config.storage_gb > 0);
    if (r.length) {
      const best = Math.max(...r.map((e) => e.config.storage_gb));
      blockers.push({
        criterion: "stockage",
        message: `Des offres respectent ton plafond en ${storageLabel(best)}${best > 128 ? " ou moins" : ""}, mais aucune en ${storageLabel(answers.minStorage)} ou plus.`,
        suggestion: { label: `Passer à ${storageLabel(best)} minimum`, patch: { minStorage: best } },
      });
    }
  }
  if (answers.os !== "any" && anyEntries(answers, models, today, ["systeme"]).length) {
    blockers.push({
      criterion: "systeme",
      message: `Aucune offre ${answers.os === "ios" ? "iPhone" : "Android"} ne respecte ton plafond, mais il en existe sur l'autre système.`,
      suggestion: { label: "Accepter iPhone et Android", patch: { os: "any" } },
    });
  }
  if (answers.conditions.length < 3 && anyEntries(answers, models, today, ["etat"]).length) {
    const others = (["neuf", "reconditionne"] as Condition[]).filter((c) => !answers.conditions.includes(c));
    blockers.push({
      criterion: "etat",
      message:
        answers.conditions.length === 1 && answers.conditions[0] === "occasion"
          ? "Entre particuliers, on ne peut afficher qu'une cote estimée, jamais une offre vérifiée : aucune ne peut être annoncée « dans ton budget »."
          : `Aucune offre dans l'état choisi, mais il en existe en ${others.map((c) => COND_ADJ[c]).join(" ou ")}.`,
      suggestion: { label: "Comparer les états", patch: { conditions: ["neuf", "reconditionne", "occasion"] } },
    });
  }
  if (answers.esim && anyEntries(answers, models, today, ["esim"]).length) {
    blockers.push({
      criterion: "esim",
      message: "Des offres existent, mais la compatibilité eSIM n'est pas confirmée pour ces modèles (une donnée inconnue ne valide pas une exigence).",
      suggestion: { label: "Retirer l'exigence eSIM", patch: { esim: false } },
    });
  }
  if (answers.need5g && anyEntries(answers, models, today, ["5g"]).length) {
    blockers.push({
      criterion: "5g",
      message: "Des offres existent dans ton budget, mais pour des modèles dont la compatibilité 5G n'est pas prouvée (4G uniquement ou non confirmée).",
      suggestion: { label: "Accepter la 4G", patch: { need5g: false } },
    });
  }
  if (answers.needWireless && anyEntries(answers, models, today, ["sans_fil"]).length) {
    blockers.push({
      criterion: "sans_fil",
      message: "Des offres respectent tes autres critères, mais aucune pour un modèle dont la recharge sans fil est confirmée.",
      suggestion: { label: "Retirer la recharge sans fil", patch: { needWireless: false } },
    });
  }
  if (answers.needDualSim && anyEntries(answers, models, today, ["double_sim"]).length) {
    blockers.push({
      criterion: "double_sim",
      message: "Des offres respectent tes autres critères, mais la double SIM n'est confirmée pour aucun de ces modèles (une donnée inconnue ne valide pas une exigence).",
      suggestion: { label: "Retirer la double SIM", patch: { needDualSim: false } },
    });
  }
  if (answers.needWater && anyEntries(answers, models, today, ["etanche"]).length) {
    blockers.push({
      criterion: "etanche",
      message: "Des offres respectent tes autres critères, mais aucune pour un modèle annoncé étanche à l'immersion (IP67 ou IP68).",
      suggestion: { label: "Retirer l'étanchéité", patch: { needWater: false } },
    });
  }
  if (answers.sizeStrict && answers.size && anyEntries(answers, models, today, ["format"]).length) {
    blockers.push({
      criterion: "format",
      message: "Des offres respectent tes autres critères, mais pas dans le format exigé.",
      suggestion: { label: "Garder le format comme simple préférence", patch: { sizeStrict: false } },
    });
  }
  if ((answers.includeBrands?.length || answers.excludeBrands?.length) && anyEntries(answers, models, today, ["marques"]).length) {
    blockers.push({
      criterion: "marques",
      message: "Des offres existent sous ton plafond, mais pas pour les marques choisies.",
      suggestion: { label: "Retirer le filtre de marques", patch: { includeBrands: [], excludeBrands: [] } },
    });
  }
  // Budget en dernier : jamais relevé automatiquement, seulement une information.
  const noBudget = anyEntries(answers, models, today, ["budget"]);
  if (noBudget.length) {
    const cheapest = noBudget.reduce((a, b) => (a.total <= b.total ? a : b));
    const known = offerTotal(cheapest.offer) !== null;
    blockers.push({
      criterion: "budget",
      message: `L'offre la moins chère qui respecte tes autres critères coûte ${euros(cheapest.total)}${known ? "" : " hors frais"} (${cheapest.model.name}${cheapest.config.storage_gb ? `, ${storageLabel(cheapest.config.storage_gb)}` : ""}, ${COND_ADJ[cheapest.offer.condition]}), au-dessus de ton plafond de ${euros(answers.budget)}.`,
      suggestion: { label: "Modifier mon budget", patch: {} },
    });
  }
  return blockers;
}
