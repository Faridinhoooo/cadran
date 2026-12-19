import "server-only";
import { latestDated, type DatedPrice, type PriceObservation } from "./dated-prices";
/** La base ne contient que des relevés de sources approuvées (scripts/prix/charger.ts) : tous admis ici. */
const DATED_ALL: ReadonlySet<string> = { has: () => true } as unknown as ReadonlySet<string>;
import { videoSources } from "./galaxy";
import { video4k60 } from "./engine";
import { getDb } from "./db";
import { excludedBrands, excludedSql, isExcludedBrand } from "./brand-policy";
import { cardVisual } from "./visual";
import { priceStatus, type PriceKind } from "./price";
import { catalogPolicy, pricedModelSql, publishedModelSql, reliableOfferSql } from "./catalog-policy";
import fs from "node:fs";
import path from "node:path";
import { modelSlug } from "./text";
import type { CandidateModel, ConfigLite, OfferLite } from "./engine";
import type { SupportRow } from "./support";
import type { BrandAliasInfo } from "./text";
import { estimateMarket, type MarketEstimate } from "./market";
import { readOngoingPatches, type OngoingPatch } from "./ongoing-patches";
import { summarize, type Level, type PressReviews } from "./reviews";

export interface BrandRow {
  id: string;
  name: string;
  parent_id: string | null;
  origin_country: string | null;
  origin_note: string | null;
  owner_group: string | null;
  headquarters: string | null;
  source_url: string | null;
  aliases: string;
}

export interface ModelRow {
  id: string;
  name: string;
  brand_id: string;
  brand_name: string;
  series_id: string | null;
  series_name: string | null;
  os: "ios" | "android" | null;
  form_factor: string | null;
  release_date: string | null;
  release_scope: string;
  release_source: string | null;
  release_level: string;
  fr_status: string;
  fr_source: string | null;
  discontinued: number;
}

export interface MediaRow {
  id: number;
  model_id: string;
  kind: "photo" | "3d";
  view: string | null;
  url: string;
  thumb_url: string | null;
  color: string | null;
  license: string;
  author: string | null;
  source_url: string;
  provider: string;
  checked_at: string;
  quality: string | null;
}

export interface SpecRow {
  key: string;
  value: string;
  kind: "annonce" | "mesure";
  source_name: string;
  source_url: string | null;
  checked_at: string | null;
  level: string;
}

export interface OfferRow extends OfferLite {
  config_id: string;
  color: string | null;
  /** Variante exacte relevée chez le vendeur (coloris, RAM + stockage ou code fabricant). */
  variant_label?: string | null;
  ram_gb?: number | null;
  source: string;
}

const db = () => getDb();
// node:sqlite renvoie des objets sans prototype : on les copie en objets ordinaires (sérialisables vers le client).
const rows = <T>(sql: string, ...p: (string | number | null)[]) => db().prepare(sql).all(...p).map((r) => ({ ...r })) as unknown as T[];
const row = <T>(sql: string, ...p: (string | number | null)[]) => {
  const r = db().prepare(sql).get(...p);
  return (r ? { ...r } : undefined) as unknown as T | undefined;
};

// Modèles visibles sur le site : marques non exclues ET, selon catalog-policy.json, au moins une offre fiable.
// Calculé à chaque requête (la fraîcheur des offres dépend de la date du jour).
const MODEL_SELECT = () => `SELECT m.id, m.name, m.brand_id, b.name AS brand_name, m.series_id, s.name AS series_name, m.os, m.form_factor,
  m.release_date, m.release_scope, m.release_source, m.release_level, m.fr_status, m.fr_source, m.discontinued
  FROM models m JOIN brands b ON b.id=m.brand_id LEFT JOIN series s ON s.id=m.series_id
  WHERE m.is_test=0 AND ${excludedSql("m.brand_id")} AND ${publishedModelSql()}`;

export function brands(): BrandRow[] {
  return rows<BrandRow>(`SELECT * FROM brands WHERE ${excludedSql("id")} ORDER BY name COLLATE NOCASE`);
}

export function brandAliases(): BrandAliasInfo[] {
  return brands().map((b) => ({ id: b.id, name: b.name, parent_id: b.parent_id, aliases: JSON.parse(b.aliases) }));
}

export function seriesList(): { id: string; brand_id: string; name: string; n: number }[] {
  return rows(`SELECT s.id, s.brand_id, s.name, COUNT(m.id) n FROM series s JOIN models m ON m.series_id=s.id AND m.is_test=0 AND ${excludedSql("m.brand_id")}
    AND ${publishedModelSql()} GROUP BY s.id ORDER BY s.name COLLATE NOCASE`);
}

export function allModels(): ModelRow[] {
  return rows<ModelRow>(`${MODEL_SELECT()} ORDER BY COALESCE(m.release_date,'0000') DESC, m.name`);
}

export function getModel(id: string): ModelRow | undefined {
  return row<ModelRow>(`${MODEL_SELECT()} AND m.id=?`, id);
}

export function getBrand(id: string) {
  return isExcludedBrand(id) ? undefined : row<BrandRow>("SELECT * FROM brands WHERE id=?", id);
}

export function specsFor(id: string): SpecRow[] {
  const list = rows<SpecRow>("SELECT key, value, kind, source_name, source_url, checked_at, level FROM specs WHERE model_id=?", id);
  const extra = Object.hasOwn(videoSources, id) && videoSources[id];
  if (!extra || video4k60(specMap(list))) return list;
  return [...list.filter(s => s.kind !== "annonce" || s.key !== "video"), {
    key: "video", value: JSON.stringify(extra.video), kind: "annonce", level: "editorial",
    source_name: extra.source, source_url: extra.url, checked_at: "2026-12-12",
  }];
}

export function specMap(list: SpecRow[], kind: "annonce" | "mesure" = "annonce"): Record<string, unknown> {
  return Object.fromEntries(list.filter((s) => s.kind === kind).map((s) => [s.key, JSON.parse(s.value)]));
}

export interface AuditRow { decision: string; net5g: string; net5g_url: string | null; net5g_source: string | null; net5g_checked: string | null; fr_kind: string | null; fr_url: string | null; fr_date: string | null; model_code: string | null; missing: string | null }

/** Décision et preuves « 5G proposé en France » d'une fiche (scripts/audit.ts). */
export function auditFor(id: string): AuditRow | undefined {
  return row<AuditRow>("SELECT decision, net5g, net5g_url, net5g_source, net5g_checked, fr_kind, fr_url, fr_date, model_code, missing FROM catalog_audit WHERE model_id=?", id);
}

/** Avis des tests publiés pour un modèle, résumés par aspect (verdict, nombre de tests, liens). */
export function pressReviewsFor(id: string): PressReviews {
  let list: { source: string; url: string; photo: Level | null; video: Level | null; autonomie: Level | null }[] = [];
  try { list = rows("SELECT source, url, photo, video, autonomie FROM press_reviews WHERE model_id=? ORDER BY source", id); } catch { return {}; }
  return summarize(list.map((r) => ({ source: r.source, url: r.url, photo: r.photo ?? undefined, video: r.video ?? undefined, autonomie: r.autonomie ?? undefined })));
}

export function supportFor(id: string): SupportRow | null {
  return row<SupportRow>("SELECT * FROM support WHERE model_id=?", id) ?? null;
}

export function supportCommitmentSourceFor(id: string, value: string) {
  try {
    return row<{ source_url: string; checked_at: string; level: string }>(
      "SELECT source_url, checked_at, level FROM support_complements WHERE model_id=? AND field='upgrade_commitment' AND value=?",
      id, JSON.stringify(value),
    );
  } catch {
    return undefined;
  }
}

/**
 * Échéance de sécurité qui a autorisé la publication (règle france_support24, table catalog_eligibility) : date,
 * précision publiée, nature et source exactes. Sert uniquement à l'affichage (catalogue, fiche, comparateur) ;
 * le moteur de recommandation garde ses propres données (supportFor).
 */
export interface PublicationSecurity { end: string; precision: "mois" | "jour"; kind: string | null; source: string | null; url: string | null }
export function publicationSecurity(): Map<string, PublicationSecurity> {
  let list: { model_id: string; end_4g: string; end_kind_4g: string | null; end_source_4g: string | null; end_url_4g: string | null }[] = [];
  try { list = rows("SELECT model_id, end_4g, end_kind_4g, end_source_4g, end_url_4g FROM catalog_eligibility WHERE decision_4g='éligible' AND end_4g IS NOT NULL"); } catch { return new Map(); }
  return new Map(list.map((r) => [r.model_id, { end: r.end_4g, precision: r.end_4g.length === 7 ? "mois" : "jour", kind: r.end_kind_4g, source: r.end_source_4g, url: r.end_url_4g }]));
}

/**
 * Modèles publiés par la règle « correctifs en cours » (fabricant sans date de fin publiée) : preuve lue dans
 * data/sources/correctifs-en-cours.json, la même que la règle de publication.
 */
let patches: Map<string, OngoingPatch> | null = null;
export function ongoingPatches(): Map<string, OngoingPatch> {
  if (patches) return patches;
  const all = readOngoingPatches();
  patches = new Map();
  let ids: { model_id: string }[] = [];
  try { ids = rows("SELECT model_id FROM catalog_eligibility WHERE decision_4g='éligible' AND end_kind_4g='correctifs en cours (sans date de fin)'"); } catch { return patches; }
  for (const { model_id } of ids) { const p = all.get(model_id); if (p) patches.set(model_id, p); }
  return patches;
}

/** Support affiché : celui de la table, avec l'échéance de sécurité alignée sur celle qui a autorisé la publication. */
export function displaySupportFor(id: string, pub = publicationSecurity()): SupportRow | null {
  const base = supportFor(id);
  const patch = ongoingPatches().get(id);
  if (patch) {
    // Aucune échéance affichée : un minimum d'un autre périmètre (PSTI britannique) reste en source, hors du suivi.
    const empty: SupportRow = { os_launch: null, os_latest_verified: null, upgrade_commitment: null, upgrade_count: null, upgrades_delivered: null, upgrade_end: null, upgrade_end_precision: null, security_years: null, security_end: null, security_end_precision: null, security_end_confirmed: 0, security_frequency: null, source_name: null, source_url: null, policy_url: null, checked_at: null };
    return { ...(base ?? empty), security_end: null, security_end_precision: null, security_end_confirmed: 0, security_years: null, security_minimum: false,
      security_level: "officiel", security_source_name: `${patch.maker} — liste officielle des correctifs de sécurité`, security_source_url: patch.url, security_patch: patch };
  }
  const p = pub.get(id);
  if (!p) return base;
  if (base && (base.level === "officiel" || base.level === "autorise") && base.security_end === p.end) return base;
  const empty: SupportRow = { os_launch: null, os_latest_verified: null, upgrade_commitment: null, upgrade_count: null, upgrades_delivered: null, upgrade_end: null, upgrade_end_precision: null, security_years: null, security_end: null, security_end_precision: null, security_end_confirmed: 0, security_frequency: null, source_name: null, source_url: null, policy_url: null, checked_at: null };
  // Échéance officielle d'un autre périmètre (relevé UE déclaré prioritaire) : gardée comme source, hors du suivi affiché.
  const other = base && (base.level === "officiel" || base.level === "autorise") && base.security_end && base.security_end !== p.end
    ? { end: base.security_end, source: base.source_name, url: base.source_url } : null;
  return { ...(base ?? empty), ...(other ? { source_name: null, source_url: null } : {}), security_end: p.end, security_end_precision: p.precision, security_end_confirmed: 0, security_years: null,
    security_level: "officiel", security_source_name: p.source, security_source_url: p.url, security_minimum: /EPREL/.test(p.kind ?? ""), security_other: other };
}

/**
 * Photos signalées « incorrecte » au contrôle visuel (data/sources/validations.json : autre modèle, gamme entière,
 * présentoir). Gardées en base et dans la source, jamais affichées.
 */
let rejected: Set<string> | null = null;
function rejectedPhotos(): Set<string> {
  if (rejected) return rejected;
  const f = path.join(process.cwd(), "data", "sources", "validations.json");
  const models = fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).models as Record<string, { photos?: Record<string, string> }>) : {};
  rejected = new Set(Object.values(models).flatMap((e) => Object.entries(e.photos ?? {}).filter(([, v]) => v === "incorrecte").map(([u]) => u)));
  return rejected;
}

export function mediaFor(id: string): MediaRow[] {
  const bad = rejectedPhotos();
  return rows<MediaRow>(`SELECT * FROM media WHERE model_id=? ORDER BY CASE view WHEN 'face' THEN 0 WHEN 'dos' THEN 1 WHEN 'profil' THEN 2 ELSE 3 END, id`, id)
    .filter((r) => !bad.has(r.url));
}

/** Visuel de vignette par modèle : détouré autorisé d'abord, puis une photo libre utilisable en miniature, sinon la première. */
export function thumbnails(): Map<string, MediaRow> {
  const all = new Map<string, MediaRow[]>();
  for (const r of rows<MediaRow>(`SELECT * FROM media WHERE kind='photo' ORDER BY CASE quality WHEN 'detoure' THEN 0 ELSE 1 END, CASE view WHEN 'face' THEN 0 WHEN 'dos' THEN 1 WHEN 'autre' THEN 2 ELSE 3 END, id`))
    if (!rejectedPhotos().has(r.url)) all.set(r.model_id, [...(all.get(r.model_id) ?? []), r]);
  const m = new Map<string, MediaRow>();
  for (const [id, list] of all) {
    const v = cardVisual(list, null);
    const pick = v.type === "photo" ? list.find((x) => (x.thumb_url ?? x.url) === v.src) : undefined;
    m.set(id, pick ?? list[0]);
  }
  return m;
}

function mapOffer(o: Record<string, unknown>): OfferRow {
  return { ...(o as unknown as OfferRow), available: !!o.available };
}

export function configsFor(id: string): (ConfigLite & { offers: OfferRow[] })[] {
  const cfgs = rows<{ id: string; storage_gb: number; ram_gb: number | null }>("SELECT * FROM configs WHERE model_id=? ORDER BY storage_gb", id);
  return cfgs.map((c) => ({
    ...c,
    offers: rows<Record<string, unknown>>("SELECT * FROM offers WHERE config_id=? AND is_test=0 ORDER BY price", c.id).map(mapOffer),
  }));
}

export function marketFor(configId: string, today: Date): MarketEstimate {
  const obs = rows<{ id: string; price: number; observed_at: string; excluded_reason: string | null }>(
    "SELECT id, price, observed_at, excluded_reason FROM market_observations WHERE config_id=? AND is_test=0",
    configId,
  );
  return estimateMarket(obs, today);
}

export interface UsedMarketOption { modelId: string; name: string; brand: string; os: string | null; storageGb: number; release: string | null; market: Extract<MarketEstimate, { ok: true }> }

/**
 * Cote d'occasion des modèles publiés : une estimation par modèle (la capacité la moins chère dont la fourchette centrale
 * commence sous le budget). Ce n'est jamais une offre : affichée à part, jamais classée avec les offres vérifiées.
 */
export function usedMarketOptions(budget: number, today: Date, filter: (o: UsedMarketOption) => boolean = () => true): UsedMarketOption[] {
  let cfg: { id: string; model_id: string; storage_gb: number }[] = [];
  try {
    cfg = rows(`SELECT c.id, c.model_id, c.storage_gb FROM configs c JOIN models m ON m.id=c.model_id
      WHERE c.storage_gb > 0 AND m.is_test=0 AND ${excludedSql("m.brand_id")} AND ${publishedModelSql()}
        AND c.id IN (SELECT config_id FROM market_observations WHERE excluded_reason IS NULL AND is_test=0)`);
  } catch { return []; }
  const best = new Map<string, UsedMarketOption>();
  for (const c of cfg) {
    const est = marketFor(c.id, today);
    if (!est.ok || est.p25 > budget) continue;
    const prev = best.get(c.model_id);
    if (prev && prev.market.median <= est.median) continue;
    const m = getModel(c.model_id)!;
    const o: UsedMarketOption = { modelId: c.model_id, name: m.name, brand: m.brand_name, os: m.os, storageGb: c.storage_gb, release: m.release_date ?? null, market: est };
    if (filter(o)) best.set(c.model_id, o);
  }
  return [...best.values()].sort((a, b) => (b.release ?? "").localeCompare(a.release ?? "") || a.market.median - b.market.median);
}

/** Tous les modèles qui ont au moins une offre (les seuls recommandables), prêts pour le moteur. */
/** Relevés de prix conservés par variante (prix datés). Table absente d'une base ancienne : aucun relevé. */
function observationsByConfig(): Map<string, PriceObservation[]> {
  const out = new Map<string, PriceObservation[]>();
  try {
    for (const r of rows<{ config_id: string; data: string }>("SELECT config_id, data FROM price_observations")) {
      out.set(r.config_id, [...(out.get(r.config_id) ?? []), JSON.parse(r.data) as PriceObservation]);
    }
  } catch { /* base sans relevés conservés */ }
  return out;
}

/** Dernier prix relevé admissible (> 3 j et ≤ 30 j, total connu) d'une capacité et d'un état, sinon null. */
export function datedFor(configId: string, condition: PriceObservation["condition"], today = new Date()): DatedPrice | null {
  const list = (observationsByConfig().get(configId) ?? []).filter((o) => o.condition === condition);
  return list.length ? latestDated(list, today, DATED_ALL) : null;
}

/** Par modèle : le prix daté le plus bas parmi ses capacités (neuf ou reconditionné), pour le catalogue. */
function datedByModel(today = new Date()): Map<string, DatedPrice> {
  const out = new Map<string, DatedPrice>();
  for (const [, list] of observationsByConfig()) for (const cond of ["neuf", "reconditionne"] as const) {
    const sub = list.filter((o) => o.condition === cond);
    const d = sub.length ? latestDated(sub, today, DATED_ALL) : null;
    if (!d) continue;
    const modelId = sub[0].modelId, cur = out.get(modelId);
    if (!cur || d.amount < cur.amount) out.set(modelId, d);
  }
  return out;
}

export function candidates(): CandidateModel[] {
  const obs = observationsByConfig();
  const ids = rows<{ id: string }>(`SELECT DISTINCT c.model_id id FROM configs c JOIN models m ON m.id=c.model_id
    WHERE m.is_test=0 AND ${excludedSql("m.brand_id")} AND ${publishedModelSql()}
      AND (EXISTS (SELECT 1 FROM offers o WHERE o.config_id=c.id AND o.is_test=0) OR c.id IN (${[...obs.keys()].map(() => "?").join(",") || "NULL"}))`, ...obs.keys());
  const policy = catalogPolicy();
  const thumbs = thumbnails();
  const net = new Map(rows<{ model_id: string; net5g: string }>("SELECT model_id, net5g FROM catalog_audit").map((r) => [r.model_id, r.net5g]));
  // Même échéance de sécurité que la fiche et le comparateur : celle qui s'applique en France (règle de publication).
  const pub = publicationSecurity();
  return ids.map(({ id }) => {
    const m = getModel(id)!;
    const sp = specsFor(id);
    return {
      id, name: m.name, brand_id: m.brand_id, brand_name: m.brand_name, os: m.os, form_factor: m.form_factor, release_date: m.release_date,
      image: thumbs.get(id)?.thumb_url ?? null, specs: specMap(sp), measured: specMap(sp, "mesure"),
      support: displaySupportFor(id, pub),
      net5g: net.get(id) === "oui" ? "oui" : net.get(id) === "non" ? "non" : null,
      reviews: pressReviewsFor(id),
      // Un prix « à partir de » n'est pas rattaché à une capacité : écarté si la règle de publication l'exige.
      configs: configsFor(id).map((c) => ({ ...c, offers: c.offers.filter((o) => policy.acceptStartingPrices || o.capacity_status !== "prix_de_depart"), observations: obs.get(c.id) ?? [] })),
    };
  });
}

export interface ModelSummary extends ModelRow {
  thumb: MediaRow | null;
  /** Compatibilité 5G établie par l'audit : « oui », « non », sinon inconnue (jamais déduite). */
  net5g: "oui" | "non" | null;
  /** Prix le plus bas en neuf / reconditionné (coût total si connu, sinon prix affiché hors frais). */
  minNew: number | null;
  minRefurb: number | null;
  /** Statut de frais de ces prix : « total » (frais inclus) ou « hors_frais » / « depart ». */
  newKind: PriceKind | null;
  refurbKind: PriceKind | null;
  security_end: string | null;
  security_end_precision: string | null;
  security_end_confirmed: number;
  specs: Record<string, unknown>;
  storages: number[];
  officialSpecs: boolean;
  supportLevel: string | null;
  /** Caractéristiques relevées sur une source officielle (seules mises en avant sur les cartes). */
  reliable: Record<string, unknown>;
  /** Offres connues mais trop anciennes ou indisponibles : « Prix à actualiser ». */
  staleOffers: number;
  /** Sans prix fiable : ce qu'on sait quand même (rupture chez le vendeur, prix « à partir de », prix ancien). */
  priceNote: { kind: "rupture" | "depart" | "ancien"; price: number; seller: string } | null;
  /** Sans offre du jour : dernier prix relevé admissible (> 3 j, ≤ 30 j), à vérifier. Jamais un prix actuel. */
  dated?: DatedPrice | null;
}

/** Données légères pour le catalogue (une requête par table, pas par modèle). */
export function catalogSummaries(): ModelSummary[] {
  const thumbs = thumbnails();
  const net = new Map(rows<{ model_id: string; net5g: string }>("SELECT model_id, net5g FROM catalog_audit").map((r) => [r.model_id, r.net5g]));
  // Prix le plus bas par état, présenté comme partout ailleurs (src/lib/price.ts) : coût total si les frais sont connus,
  // sinon prix affiché « hors frais ». À montant égal, une offre frais inclus passe devant.
  type Best = { amount: number; kind: PriceKind };
  const prices = new Map<string, { neuf: Best | null; reco: Best | null }>();
  for (const r of rows<{ model_id: string; condition: string; price: number; mandatory_fees: number | null; shipping: number | null; capacity_status: string }>(
    `SELECT c.model_id, o.condition, o.price, o.mandatory_fees, o.shipping, o.capacity_status FROM offers o
      JOIN configs c ON c.id=o.config_id WHERE ${reliableOfferSql(catalogPolicy())}`)) {
    if (r.condition !== "neuf" && r.condition !== "reconditionne") continue;
    const p = priceStatus(r);
    const e = prices.get(r.model_id) ?? { neuf: null, reco: null };
    const k = r.condition === "neuf" ? "neuf" : "reco";
    const cur = e[k];
    if (!cur || p.amount < cur.amount || (p.amount === cur.amount && p.kind === "total")) e[k] = { amount: p.amount, kind: p.kind };
    prices.set(r.model_id, e);
  }
  const sup = new Map(rows<{ model_id: string; security_end: string | null; security_end_precision: string | null; security_end_confirmed: number; level: string }>(
    "SELECT model_id, security_end, security_end_precision, security_end_confirmed, level FROM support").map((s) => [s.model_id, s]));
  const official = new Set(rows<{ model_id: string }>("SELECT DISTINCT model_id FROM specs WHERE level='officiel'").map((r) => r.model_id));
  const specs = new Map<string, Record<string, unknown>>();
  const reliable = new Map<string, Record<string, unknown>>();
  for (const s of rows<{ model_id: string; key: string; value: string; level: string }>("SELECT model_id, key, value, level FROM specs WHERE kind='annonce'")) {
    const o = specs.get(s.model_id) ?? {};
    o[s.key] = JSON.parse(s.value);
    specs.set(s.model_id, o);
    if (s.level === "officiel" || s.level === "autorise") {
      const r = reliable.get(s.model_id) ?? {};
      r[s.key] = JSON.parse(s.value);
      reliable.set(s.model_id, r);
    }
  }
  for (const [id, extra] of Object.entries(videoSources)) {
    const model = specs.get(id);
    if (model && !video4k60(model)) model.video = extra.video;
  }
  const cutoff = new Date(Date.now() - 7 * 864e5).toISOString();
  const fresh = new Set(rows<{ model_id: string }>(`SELECT DISTINCT c.model_id FROM offers o JOIN configs c ON c.id=o.config_id
    WHERE o.available=1 AND o.is_test=0 AND o.is_demo=0 AND o.checked_at >= ?`, cutoff).map((r) => r.model_id));
  const staleCount = new Map(rows<{ model_id: string; n: number }>(`SELECT c.model_id, COUNT(*) n FROM offers o JOIN configs c ON c.id=o.config_id
    WHERE o.is_test=0 GROUP BY c.model_id`).map((r) => [r.model_id, r.n]));
  // Dernière information de prix non fiable, par ordre d'intérêt : rupture récente, prix de départ récent, prix ancien.
  const notes = new Map<string, ModelSummary["priceNote"]>();
  for (const r of rows<{ model_id: string; kind: "rupture" | "depart" | "ancien"; price: number; seller: string }>(`
      SELECT c.model_id, CASE WHEN o.checked_at < ? THEN 'ancien' WHEN o.stock='rupture' THEN 'rupture' ELSE 'depart' END kind, o.price, o.seller
      FROM offers o JOIN configs c ON c.id=o.config_id
      WHERE o.is_test=0 AND o.is_demo=0 AND COALESCE(o.variant_check,'')<>'ecart'
      ORDER BY CASE WHEN o.checked_at < ? THEN 2 WHEN o.stock='rupture' THEN 0 ELSE 1 END, o.price`, cutoff, cutoff))
    if (!notes.has(r.model_id)) notes.set(r.model_id, { kind: r.kind, price: r.price, seller: r.seller });
  const storages = new Map<string, number[]>();
  for (const c of rows<{ model_id: string; storage_gb: number }>("SELECT model_id, storage_gb FROM configs ORDER BY storage_gb")) {
    storages.set(c.model_id, [...(storages.get(c.model_id) ?? []), c.storage_gb]);
  }
  const datedMap = datedByModel();
  return allModels().map((m) => {
    const s = sup.get(m.id);
    return {
      ...m, thumb: thumbs.get(m.id) ?? null, net5g: net.get(m.id) === "oui" ? "oui" : net.get(m.id) === "non" ? "non" : null, minNew: prices.get(m.id)?.neuf?.amount ?? null, minRefurb: prices.get(m.id)?.reco?.amount ?? null,
      newKind: prices.get(m.id)?.neuf?.kind ?? null, refurbKind: prices.get(m.id)?.reco?.kind ?? null,
      security_end: s?.security_end ?? null, security_end_precision: s?.security_end_precision ?? null, security_end_confirmed: s?.security_end_confirmed ?? 0,
      specs: specs.get(m.id) ?? {}, storages: storages.get(m.id) ?? [],
      officialSpecs: official.has(m.id), supportLevel: s?.level ?? null,
      reliable: reliable.get(m.id) ?? {},
      staleOffers: fresh.has(m.id) ? 0 : staleCount.get(m.id) ?? 0,
      priceNote: prices.has(m.id) ? null : notes.get(m.id) ?? null,
      dated: prices.has(m.id) ? null : datedMap.get(m.id) ?? null,
    };
  });
}

export function coverage() {
  const byBrand = rows<{ brand: string; brand_id: string; n: number; confirmed: number; with_specs: number; with_official: number; with_media: number; with_offers: number }>(`
    SELECT b.name brand, b.id brand_id, COUNT(m.id) n, SUM(m.fr_status='confirme') confirmed,
      SUM(EXISTS(SELECT 1 FROM specs s WHERE s.model_id=m.id AND s.level IN ('officiel','autorise'))) with_official,
      SUM(EXISTS(SELECT 1 FROM specs s WHERE s.model_id=m.id)) with_specs,
      SUM(EXISTS(SELECT 1 FROM media d WHERE d.model_id=m.id)) with_media,
      SUM(EXISTS(SELECT 1 FROM offers o JOIN configs c ON c.id=o.config_id WHERE c.model_id=m.id AND o.available=1)) with_offers
    FROM brands b LEFT JOIN models m ON m.brand_id=b.id AND m.is_test=0 WHERE ${excludedSql("b.id")} GROUP BY b.id ORDER BY n DESC`);
  const bySeries = rows<{ brand: string; series: string; n: number }>(`SELECT b.name brand, s.name series, COUNT(m.id) n FROM models m
    JOIN brands b ON b.id=m.brand_id JOIN series s ON s.id=m.series_id WHERE m.is_test=0 AND ${excludedSql("m.brand_id")} GROUP BY s.id ORDER BY b.name, s.name`);
  const byYear = rows<{ year: string; n: number }>(`SELECT COALESCE(substr(release_date,1,4),'inconnue') year, COUNT(*) n FROM models m
    WHERE is_test=0 AND ${excludedSql("m.brand_id")} GROUP BY year ORDER BY year`);
  const runs = rows<{ source: string; finished_at: string | null; status: string; added: number; updated: number; notes: string | null }>(`
    SELECT r.source, r.finished_at, r.status, r.added, r.updated, r.notes FROM import_runs r
    WHERE r.id = (SELECT MAX(id) FROM import_runs r2 WHERE r2.source=r.source) ORDER BY r.finished_at DESC`);
  const totals = row<{ models: number; published: number; priced: number; offers: number; recentOffers: number; media: number; officialSpecs: number; officialSupport: number; editorialSpecs: number }>(`SELECT
    (SELECT COUNT(DISTINCT model_id) FROM specs WHERE level IN ('officiel','autorise')) officialSpecs,
    (SELECT COUNT(*) FROM support WHERE level IN ('officiel','autorise')) officialSupport,
    (SELECT COUNT(DISTINCT model_id) FROM specs WHERE level='editorial' AND key<>'chip_tier' AND model_id NOT IN (SELECT model_id FROM specs WHERE level IN ('officiel','autorise'))) editorialSpecs,
    (SELECT COUNT(*) FROM models m WHERE is_test=0 AND ${excludedSql("m.brand_id")}) models,
    (SELECT COUNT(*) FROM models m WHERE is_test=0 AND ${excludedSql("m.brand_id")} AND ${publishedModelSql()}) published,
    (SELECT COUNT(*) FROM models m WHERE is_test=0 AND ${excludedSql("m.brand_id")} AND ${pricedModelSql()}) priced,
    (SELECT COUNT(*) FROM offers WHERE available=1 AND is_test=0) offers,
    (SELECT COUNT(*) FROM offers o WHERE ${reliableOfferSql(catalogPolicy())}) recentOffers,
    (SELECT COUNT(DISTINCT model_id) FROM media) media`)!;
  return { byBrand, bySeries, byYear, runs, totals };
}

export function lastUpdate(): string | null {
  return row<{ t: string | null }>("SELECT MAX(finished_at) t FROM import_runs WHERE status='ok'")?.t ?? null;
}

export const MERCHANT_SOURCES = ["Apple Store FR (neuf)", "Apple reconditionné FR", "Samsung Shop FR", "Xiaomi Store FR", "Google Store FR"];

/** Dernier relevé réussi de chaque source marchande ; un échec ultérieur ne le remplace pas. */
export function merchantSyncs(): { source: string; lastOk: string | null; lastFailed: boolean }[] {
  return MERCHANT_SOURCES.map((source) => {
    const ok = row<{ t: string | null }>("SELECT MAX(finished_at) t FROM import_runs WHERE source=? AND status='ok'", source)?.t ?? null;
    const last = row<{ status: string }>("SELECT status FROM import_runs WHERE source=? ORDER BY id DESC LIMIT 1", source);
    return { source, lastOk: ok, lastFailed: last?.status === "echec" };
  });
}

/** Inventaire REDMI France (data/sources/redmi-fr.json) comparé au catalogue. */
export function redmiInventoryStatus() {
  const inv = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "redmi-fr.json"), "utf8")) as {
    sources: string[]; models: { tag: string; name: string; family: string; year: number | null }[]; to_check: { name: string; reason: string }[];
  };
  const ids = new Set(rows<{ id: string }>("SELECT id FROM models WHERE brand_id='redmi' AND is_test=0").map((r) => r.id));
  const families = ["REDMI", "REDMI Note", "REDMI A", "REDMI C"];
  const years = [...new Set(inv.models.map((m) => (m.year === null ? "non publiée" : String(m.year))))].sort();
  return {
    sources: inv.sources,
    inventory: inv.models.map((m) => ({ ...m, year: m.year === null ? null : String(m.year) })),
    inCatalog: inv.models.filter((m) => ids.has(modelSlug("REDMI", m.name))).length,
    families, years, toCheck: inv.to_check,
    excluded: [...excludedBrands()].map((b) => ({ hmd: "HMD", tcl: "TCL", agm: "AGM", spc: "SPC", fossibot: "FOSSiBOT", umidigi: "UMIDIGI", cmf: "CMF", htc: "HTC", iiif150: "IIIF150" } as Record<string, string>)[b] ?? b[0].toUpperCase() + b.slice(1)),
  };
}

export interface BestPrice { amount: number; kind: PriceKind; seller: string; url: string }

/**
 * Meilleur prix actuel par capacité et par état, mêmes règles que le catalogue (offres fiables et récentes).
 * Sert au suivi des prix : la liste complète est renvoyée, la liste des suivis du visiteur ne quitte pas son navigateur.
 */
export function currentBestPrices(): Record<string, { model_id: string; name: string; storage_gb: number; neuf?: BestPrice; reconditionne?: BestPrice }> {
  const out: ReturnType<typeof currentBestPrices> = {};
  for (const r of rows<{ config_id: string; model_id: string; name: string; storage_gb: number; condition: string; price: number; mandatory_fees: number | null; shipping: number | null; capacity_status: string; seller: string; url: string }>(
    `SELECT o.config_id, c.model_id, m.name, c.storage_gb, o.condition, o.price, o.mandatory_fees, o.shipping, o.capacity_status, o.seller, o.url
      FROM offers o JOIN configs c ON c.id=o.config_id JOIN models m ON m.id=c.model_id
      WHERE ${reliableOfferSql(catalogPolicy())} AND ${excludedSql("m.brand_id")} AND ${publishedModelSql()}`)) {
    if (r.condition !== "neuf" && r.condition !== "reconditionne") continue;
    const p = priceStatus(r);
    const e = (out[r.config_id] ??= { model_id: r.model_id, name: r.name, storage_gb: r.storage_gb });
    const cur = e[r.condition];
    if (!cur || p.amount < cur.amount || (p.amount === cur.amount && p.kind === "total")) e[r.condition] = { amount: p.amount, kind: p.kind, seller: r.seller, url: r.url };
  }
  return out;
}

/** Le vérificateur eSIM suit exactement la liste publique et ne charge que la caractéristique utile. */
export function esimDevices() {
  const sources = new Map(rows<Pick<SpecRow, "source_url" | "value" | "level"> & {model_id:string}>(
    "SELECT model_id,value,level,source_url FROM specs WHERE kind='annonce' AND key='esim'"
  ).map(r => [r.model_id,r]));
  return allModels().map(m => {
    const row = sources.get(m.id);
    const name = m.name.toLowerCase().startsWith(m.brand_name.toLowerCase()) ? m.name : m.brand_name+" "+m.name;
    return {
      id:m.id, name,
      value:row?.value==="true" ? true : row?.value==="false" ? false : null,
      verified:row?.level==="officiel" || row?.level==="autorise",
      source:row?.source_url?.startsWith("https://") ? row.source_url : null,
    };
  });
}
