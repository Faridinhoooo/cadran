/**
 * Étiquette énergie européenne des smartphones (base publique EPREL, règlement (UE) 2023/1669) :
 * autonomie par cycle selon un protocole commun, capacité de batterie, cycles de charge, réparabilité, chutes,
 * étanchéité, durée minimale de mises à jour. Données déclarées par le fabricant, publiques et vérifiables par
 * la Commission européenne ; réutilisation autorisée (décision 2011/833/UE), source citée sur chaque valeur.
 *
 * EPREL identifie un téléphone par son code réglementaire (A3717, SM-S947B, GTF7P…), jamais par son nom
 * commercial. Correspondance code → modèle, uniquement par des sources publiques :
 *  1. page Apple « Identifier votre modèle d'iPhone » ;
 *  2. références Samsung déjà relevées (Open Icecat, boutique Samsung) ;
 *  3. jeu de données ouvert « DAS des téléphones mobiles » de l'ANFR (« PIXEL 9a (GTF7P) ») ;
 *  4. références lues dans l'étiquette et la fiche d'information officielles jointes aux pages d'achat Xiaomi France
 *     (data/sources/xiaomi-eprel-codes.json) et numéros de modèle des guides réglementaires Google
 *     (data/sources/google-eprel-codes.json) ;
 *  5. code identique au nom commercial (petites marques : « WP36 »).
 * Un code sans correspondance certaine est ignoré : jamais de rapprochement approximatif.
 *
 * Accès (conditions de la Commission, https://eprel.ec.europa.eu/screen/requestpublicapikey) : « Une clé API est
 * nécessaire pour appeler l'API du site public ». Deux modes, jamais d'appel sans clé ni d'en-tête de navigateur imité :
 *  - EPREL_API_KEY présente dans .env.local / Vercel → API publique officielle (clé envoyée dans l'en-tête
 *    EPREL_API_KEY_HEADER, « x-api-key » par défaut : nom À CONFIRMER dans la documentation officielle, réservée aux
 *    comptes EU Login). Mode non testé tant que la clé n'a pas été obtenue.
 *  - sans clé → relevé versionné data/sources/eprel-releve.json (valeurs déjà obtenues, datées), appliqué sans appel
 *    réseau et seulement s'il a moins de EPREL_RELEVE_MAX_JOURS jours (conditions de l'API, art. 4 § 2 f : des données
 *    stockées localement doivent rester à jour). Au-delà, les valeurs ne sont plus appliquées.
 * Réutilisation : conditions de l'API EPREL (art. 4 § 1 v : outils de comparaison autorisés ; § 3 : citer la source).
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { normalize } from "../src/lib/text";

import { botUserAgent } from "../src/lib/user-agent";

const UA = botUserAgent();
export const EPREL_RELEVE_MAX_JOURS = 60;
const GROUP = "smartphonestablets20231669";
const SOURCE = "Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant";
type Stats = { added: number; updated: number; notes: string[] };

export interface EprelRecord {
  modelIdentifier: string;
  supplierOrTrademark: string | null;
  deviceType: string;
  eprelRegistrationNumber: string;
  ratedBatteryCapacity: number | null;
  batteryEndurancePerCycleInHours: number | null;
  batteryEnduranceInCycles: number | null;
  repairabilityClass: string | null;
  repeatedFreeFallReliabilityClass: string | null;
  ingressProtectionRating: string | null;
  minYearsSoftwareUpdates: number | null;
  energyClass: string | null;
  onMarketStartDate: number[] | null;
  availabilityInEUEEACountries?: string | null;
}

/** Code réglementaire comparable : « SM-S947B/DS » → « SMS947B », « 2409BRN2CL » inchangé. */
export const codeKey = (c: string) => c.toUpperCase().replace(/\/DS$|\/DSN$/, "").replace(/[^A-Z0-9]/g, "");

/** Code entre parenthèses quand le fabricant déclare « nom (code) » : « edge 70 (XT2601-2) » → « XT2601-2 ». */
export const innerCode = (id: string) => id.match(/\(([A-Za-z0-9-]{4,})\)\s*$/)?.[1] ?? null;

/** Nom comparable, sans marque ni réseau : « Galaxy A57 5G » → « galaxya57 ». */
export const nameKey = (s: string) =>
  normalize(s).replace(/\b(apple|samsung|google|xiaomi|honor|oppo|oneplus|realme|vivo|sony|nothing|asus|zte)\b/g, " ")
    .replace(/\b(4g|5g)\b/g, " ").replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "");

/** Marque EPREL → marques du catalogue où chercher. */
export function brandsFor(trademark: string | null): string[] {
  const t = (trademark ?? "").toLowerCase();
  if (/xiaomi|redmi|poco/.test(t)) return ["xiaomi", "redmi", "poco"];
  if (/nubia|zte|redmagic/.test(t)) return ["nubia"];
  if (/oscal|blackview/.test(t)) return ["blackview"];
  if (/nothing|cmf/.test(t)) return ["nothing", "cmf"];
  const map: [RegExp, string][] = [[/apple/, "apple"], [/samsung/, "samsung"], [/google/, "google"], [/honor/, "honor"], [/oppo/, "oppo"],
    [/oneplus/, "oneplus"], [/realme/, "realme"], [/vivo/, "vivo"], [/sony/, "sony"], [/asus/, "asus"], [/oukitel/, "oukitel"],
    [/doogee/, "doogee"], [/cubot/, "cubot"], [/ulefone/, "ulefone"], [/umidigi/, "umidigi"], [/doro/, "doro"], [/fossibot/, "fossibot"],
    [/iiif150/, "iiif150"], [/agm/, "agm"], [/infinix/, "infinix"], [/unihertz/, "unihertz"], [/^spc|spc /, "spc"], [/htc/, "htc"]];
  return map.filter(([re]) => re.test(t)).map(([, b]) => b);
}

/** Page Apple « Identifier votre modèle d'iPhone » : nom → codes A####. */
export function parseAppleModelNumbers(html: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const dec = (s: string) => s.replace(/&nbsp;|&#160;/g, " ").replace(/&eacute;/g, "é").replace(/&egrave;/g, "è").replace(/<[^>]+>/g, " ");
  for (const block of html.split(/<h2[^>]*>/).slice(1)) {
    const name = dec(block.slice(0, block.indexOf("</h2>"))).trim();
    const nums = dec(block).match(/Numéros? de modèle\s*:\s*([^<]+)/)?.[1] ?? "";
    const codes = [...nums.matchAll(/\bA\d{4}\b/g)].map((m) => m[0]);
    if (/^iPhone/.test(name) && codes.length) out.set(name, codes);
  }
  return out;
}

/** Fiche ANFR « PIXEL 9a (GTF7P) » → { nom: « PIXEL 9a », codes: [« GTF7P »] }. */
export function parseAnfrModel(modele: string): { name: string; codes: string[] } {
  const codes = [...modele.matchAll(/\(([^)]+)\)/g)].flatMap((m) => m[1].split(/[\/,]| - /)).map((c) => c.trim()).filter((c) => /[A-Z].*\d|\d.*[A-Z]/i.test(c) && c.length >= 4);
  return { name: modele.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim(), codes };
}

async function json<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${r.status} ${url.replace(/[?].*$/, "")}`);
  return r.json() as Promise<T>;
}

/** En-têtes de l'API officielle ; null sans clé (aucun appel n'est alors effectué). */
export function eprelAuth(env: Record<string, string | undefined> = process.env): Record<string, string> | null {
  const key = env.EPREL_API_KEY?.trim();
  if (!key) return null;
  return { [env.EPREL_API_KEY_HEADER?.trim() || "x-api-key"]: key };
}

export async function fetchEprel(auth = eprelAuth()): Promise<EprelRecord[]> {
  if (!auth) throw new Error("EPREL_API_KEY absente : API officielle non interrogée");
  const out: EprelRecord[] = [];
  for (let page = 1; page <= 60; page++) {
    const j = await json<{ size: number; hits: EprelRecord[] }>(`https://eprel.ec.europa.eu/api/products/${GROUP}?_page=${page}&_limit=100`, auth);
    out.push(...j.hits);
    if (out.length >= j.size || !j.hits.length) break;
    await new Promise((r) => setTimeout(r, 800));
  }
  return out.filter((h) => h.deviceType === "SMARTPHONE");
}

export async function importEprel(db: DatabaseSync, stats: Stats, root = process.cwd()) {
  const auth = eprelAuth();
  if (!auth) {
    const r = applyEprelReleve(db, stats, root);
    stats.notes.push(r);
    return;
  }
  stats.notes.push("mode API officielle EPREL (clé configurée)");
  const records = await fetchEprel(auth);
  const models = db.prepare("SELECT id, brand_id, name FROM models WHERE is_test=0").all() as { id: string; brand_id: string; name: string }[];
  const byName = new Map<string, string[]>(); // brand|nameKey → ids
  for (const m of models) {
    const k = `${m.brand_id}|${nameKey(m.name)}`;
    byName.set(k, [...(byName.get(k) ?? []), m.id]);
  }
  const findByName = (brands: string[], name: string) => {
    const ids = brands.flatMap((b) => byName.get(`${b}|${nameKey(name)}`) ?? []);
    return ids.length === 1 ? ids[0] : null; // ambigu → ignoré
  };
  const codeToModel = new Map<string, string>();
  const add = (code: string, id: string | null) => { if (id && !codeToModel.has(codeKey(code))) codeToModel.set(codeKey(code), id); };

  // 1. Apple
  try {
    const res = await fetch("https://support.apple.com/fr-fr/108044", { headers: { "User-Agent": UA, "Accept-Language": "fr-FR" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    for (const [name, codes] of parseAppleModelNumbers(html)) {
      const id = findByName(["apple"], name === "iPhone Air" ? "iPhone 17 Air" : name);
      for (const c of codes) add(c, id);
    }
  } catch (e) { stats.notes.push(`page Apple des numéros de modèle indisponible (${(e as Error).message})`); }

  // 2. Samsung : références relevées (SM-A576BDBBEUB → SM-A576B)
  const refs = [
    ...(db.prepare("SELECT value, model_id FROM product_ids WHERE value LIKE 'SM-%'").all() as { value: string; model_id: string }[]),
    ...(db.prepare(`SELECT o.url value, c.model_id FROM offers o JOIN configs c ON c.id=o.config_id WHERE o.source='samsung-fr'`).all() as { value: string; model_id: string }[]),
  ];
  for (const r of refs) for (const m of r.value.toUpperCase().matchAll(/SM-?([A-Z]\d{3}[A-Z])/g)) add(`SM${m[1]}`, r.model_id);

  // 2 bis. Codes réglementaires lus sur les pages officielles (OPPO : CPHxxxx)
  try {
    for (const r of db.prepare("SELECT value, model_id FROM product_ids WHERE scheme='regulatory'").all() as { value: string; model_id: string }[]) add(r.value, r.model_id);
  } catch { /* table absente */ }

  // 3. ANFR (données ouvertes, Licence Ouverte)
  try {
    const anfr = await json<{ records: { fields: { marque: string; modele: string } }[] }>(
      "https://data.anfr.fr/d4c/api/records/1.0/search/?dataset=das-telephonie-mobile&rows=5000");
    for (const { fields } of anfr.records) {
      const { name, codes } = parseAnfrModel(fields.modele ?? "");
      if (!codes.length) continue;
      const id = findByName(brandsFor(fields.marque), name);
      for (const c of codes) add(c, id);
    }
  } catch (e) { stats.notes.push(`données ANFR indisponibles (${(e as Error).message})`); }

  // 4. Xiaomi, REDMI, POCO : références des étiquettes et fiches officielles (fichier versionné)
  //    et Google : numéros de modèle européens des guides réglementaires officiels ;
  //    autres marques : correspondances code → modèle confirmées par deux sources officielles (eprel-codes-verifies.json).
  const known = new Set(models.map((m) => m.id));
  for (const file of ["xiaomi-eprel-codes.json", "google-eprel-codes.json", "eprel-codes-verifies.json"]) {
    const xf = path.join(process.cwd(), "data", "sources", file);
    if (!fs.existsSync(xf)) continue;
    for (const [id, e] of Object.entries((JSON.parse(fs.readFileSync(xf, "utf8")).models ?? {}) as Record<string, { codes: string[] }>))
      if (known.has(id)) for (const c of e.codes) add(c, id);
  }

  // 5. Rattachement, puis code = nom commercial
  const chosen = new Map<string, EprelRecord>();
  let unmatched = 0;
  for (const r of records) {
    const brands = brandsFor(r.supplierOrTrademark);
    const id = codeToModel.get(codeKey(r.modelIdentifier)) ?? codeToModel.get(codeKey(innerCode(r.modelIdentifier) ?? "")) ??
      (brands.length ? findByName(brands, r.modelIdentifier) : null);
    if (!id) { unmatched++; continue; }
    // Plusieurs fiches pour un modèle (variantes régionales) : celle vendue dans toute l'UE, sinon la plus récente.
    const prev = chosen.get(id);
    const score = (x: EprelRecord) => (x.availabilityInEUEEACountries === "ALL" ? 1e9 : 0) + Number(x.eprelRegistrationNumber);
    if (!prev || score(r) > score(prev)) chosen.set(id, r);
  }
  // 5 bis. Rattachements déjà validés (numéro d'enregistrement EPREL du relevé versionné) : correspondance exacte,
  // utilisée quand la source des codes est indisponible (ex. page Apple refusée). Les garde-fous s'appliquent ensuite.
  const byRegistration = linkByRegistration(records, chosen, root, known);
  if (byRegistration) stats.notes.push(`${byRegistration} modèle(s) rattaché(s) par leur numéro d'enregistrement EPREL déjà validé`);

  const today = new Date().toISOString().slice(0, 10);
  const put = (id: string, key: string, kind: "annonce" | "mesure", value: unknown, url: string, overwriteOfficial: boolean) =>
    putEprel(db, stats, id, key, kind, value, url, overwriteOfficial, today);
  // Garde-fous : (1) capacité « nominale » EPREL cohérente avec la capacité publiée par le fabricant (la nominale est
  // en général 2 à 5 % sous la capacité « typique ») ; (2) valeurs strictement identiques déclarées pour plusieurs
  // modèles différents (copie d'une fiche à l'autre) : écartées, faute de pouvoir savoir laquelle est juste.
  const sig = (r: EprelRecord) => `${r.supplierOrTrademark}|${r.ratedBatteryCapacity}|${r.batteryEndurancePerCycleInHours}`;
  const sigCount = new Map<string, Set<string>>();
  for (const [id, r] of chosen) sigCount.set(sig(r), new Set([...(sigCount.get(sig(r)) ?? []), id]));
  let rejected = 0;
  const rejectedIds = new Set<string>();
  for (const [id, r] of [...chosen]) {
    const known = db.prepare("SELECT value FROM specs WHERE model_id=? AND key='battery_mah' AND kind='annonce'").get(id) as { value: string } | undefined;
    const typical = known ? Number(JSON.parse(known.value)) : null;
    const nominal = nominalBatteryCapacity(r);
    const ratio = typical && nominal ? nominal / typical : 1;
    const copied = (sigCount.get(sig(r))?.size ?? 0) > 1;
    if (ratio < 0.88 || ratio > 1.05 || copied) {
      chosen.delete(id);
      rejectedIds.add(id);
      rejected++;
      stats.notes.push(`fiche EPREL écartée pour ${id} (${r.modelIdentifier}) : ${copied ? "valeurs identiques à d'autres modèles" : `capacité ${nominal} mAh incohérente avec ${typical} mAh publiés`}`);
    }
  }

  const fresh: EprelReleve["models"] = {};
  for (const [id, r] of chosen) {
    const url = `https://eprel.ec.europa.eu/screen/product/${GROUP}/${r.eprelRegistrationNumber}`;
    const values = eprelValues(r);
    // Autonomie selon le protocole commun de l'étiquette : la seule mesure comparable entre toutes les marques.
    for (const [key, kind, over] of EPREL_KEYS) put(id, key, kind, values[key], url, over);
    fresh[id] = { registration: String(r.eprelRegistrationNumber), checked_at: today, code: r.modelIdentifier, values };
  }
  // Réponse du jour fusionnée avec le relevé précédent : une valeur officielle absente aujourd'hui (réponse incomplète,
  // fiche non rattachée) est conservée avec sa date et réappliquée ; une nouvelle valeur officielle la remplace.
  const merged = mergeEprelReleve(readEprelReleve(root), fresh);
  // Fiche écartée aujourd'hui par un garde-fou : ses anciennes valeurs restent dans le fichier mais ne sont pas réappliquées.
  const kept = applyKept(db, stats, merged.file, new Set(chosen.keys()), new Date(), rejectedIds);
  if (kept) stats.notes.push(`${kept} valeur(s) EPREL absente(s) de la réponse du jour reprise(s) du relevé précédent`);
  if (merged.corrected) stats.notes.push(`${merged.corrected} valeur(s) EPREL corrigée(s) par la réponse du jour`);
  // Relevé local mis à jour depuis l'API (hors build Vercel, dont le disque n'est pas conservé).
  if (process.env.VERCEL !== "1") fs.writeFileSync(relevePath(root), JSON.stringify(merged.file, null, 2) + "\n");
  if (process.env.EPREL_DEBUG) for (const [id, r] of chosen) stats.notes.push(`  ${id} ← ${r.supplierOrTrademark} ${r.modelIdentifier} (${r.ratedBatteryCapacity} mAh, ${r.batteryEndurancePerCycleInHours} h)`);
  stats.notes.push(`${records.length} fiches smartphone EPREL ; ${chosen.size} modèles du catalogue rattachés ; ${unmatched} fiches sans correspondance certaine (ignorées) ; ${rejected} écartées par les garde-fous ; ${codeToModel.size} codes connus`);
}

/** Complète `chosen` avec les modèles du relevé versionné dont la fiche (même numéro d'enregistrement) est présente
 *  dans la réponse de l'API. Ne remplace jamais un rattachement déjà trouvé ; une fiche déjà prise par un autre modèle est ignorée. */
export function linkByRegistration(records: EprelRecord[], chosen: Map<string, EprelRecord>, root: string, known: Set<string>): number {
  const f = relevePath(root);
  if (!fs.existsSync(f)) return 0;
  const rel = JSON.parse(fs.readFileSync(f, "utf8")) as EprelReleve;
  const byReg = new Map(records.map((r) => [String(r.eprelRegistrationNumber), r]));
  const taken = new Set([...chosen.values()].map((r) => String(r.eprelRegistrationNumber)));
  let n = 0;
  for (const [id, m] of Object.entries(rel.models)) {
    const r = byReg.get(String(m.registration));
    if (!known.has(id) || chosen.has(id) || !r || taken.has(String(m.registration))) continue;
    chosen.set(id, r);
    taken.add(String(m.registration));
    n++;
  }
  return n;
}

/** Clés EPREL : [clé, nature, remplace une valeur déjà relevée ?] (capacité et IP : la fiche constructeur prime). */
const EPREL_KEYS: [string, "annonce" | "mesure", boolean][] = [
  ["autonomy_h", "mesure", true], ["battery_mah", "annonce", false], ["eu_battery_cycles", "annonce", true], ["eu_repairability", "annonce", true],
  ["eu_drop_class", "annonce", true], ["eu_update_years", "annonce", true], ["eu_energy_class", "annonce", true], ["ip", "annonce", false],
];

function putEprel(db: DatabaseSync, stats: Stats, id: string, key: string, kind: "annonce" | "mesure", value: unknown, url: string, overwriteOfficial: boolean, checkedAt: string) {
  if (value === null || value === undefined) return;
  const prev = db.prepare("SELECT level FROM specs WHERE model_id=? AND key=? AND kind=?").get(id, key, kind) as { level: string } | undefined;
  if (prev && !overwriteOfficial) return; // une valeur déjà relevée (fiche constructeur, Icecat) reste prioritaire
  db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,?,?,?,?,'officiel')
    ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url,
    checked_at=excluded.checked_at, level='officiel'`).run(id, key, JSON.stringify(value), kind, SOURCE, url, checkedAt);
  stats.updated++;
}

/** Valeur conservée d'un relevé précédent (absente de la réponse du jour), avec la date où elle a été relevée. */
export interface EprelKept { value: unknown; releve_le: string }
/** code : identifiant de modèle déclaré à EPREL (variante européenne : A3288, SM-S931B/DS…), sert au rattachement des offres. */
export interface EprelEntry { registration: string; checked_at: string; code?: string; values: Record<string, unknown>; conserves?: Record<string, EprelKept> }
export interface EprelReleve { _about: string; checked_at: string; models: Record<string, EprelEntry> }
const relevePath = (root: string) => path.join(root, "data", "sources", "eprel-releve.json");
const ABOUT = "Valeurs de l'étiquette énergie UE (EPREL) déjà relevées, par fiche du catalogue, avec le numéro d'enregistrement EPREL. Appliquées au build sans appel réseau tant qu'aucune clé API n'est configurée, chaque valeur seulement si elle a été relevée il y a moins de 60 jours. « conserves » : valeurs absentes d'une réponse ultérieure (réponse incomplète), gardées avec leur date ; une nouvelle valeur officielle les remplace. Source : Commission européenne, base EPREL.";

// Guide UE du RMX5085 : 3 425 mAh à 7,66 V = 6 850 mAh à 3,83 V (26,24 Wh).
// https://image01.realme.net/general/20251022/176110100189537a1d79fe01f449fbd8358a4d228e604.pdf
function nominalBatteryCapacity(r: EprelRecord): number | null {
  if (
    String(r.eprelRegistrationNumber) === "2304601" &&
    codeKey(r.modelIdentifier) === "RMX5085" &&
    r.supplierOrTrademark?.trim().toLowerCase() === "realme" &&
    r.ratedBatteryCapacity === 3425
  ) return 6850;
  return r.ratedBatteryCapacity;
}

/** Valeurs d'une fiche EPREL, sous les clés du catalogue (valeurs absentes omises : jamais de zéro ni de « non »). */
export function eprelValues(r: EprelRecord): Record<string, unknown> {
  const v: Record<string, unknown> = {
    autonomy_h: r.batteryEndurancePerCycleInHours, battery_mah: nominalBatteryCapacity(r),
    eu_battery_cycles: r.batteryEnduranceInCycles ? r.batteryEnduranceInCycles * 100 : null, eu_repairability: r.repairabilityClass,
    eu_drop_class: r.repeatedFreeFallReliabilityClass, eu_update_years: r.minYearsSoftwareUpdates, eu_energy_class: r.energyClass, ip: r.ingressProtectionRating,
  };
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined));
}

export function readEprelReleve(root = process.cwd()): EprelReleve | null {
  const f = relevePath(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as EprelReleve) : null;
}

/**
 * Fusionne la réponse du jour avec le relevé précédent, sans jamais rien supprimer :
 *  - valeur présente aujourd'hui : elle s'applique (et corrige l'ancienne si elle diffère : nouvelle preuve officielle) ;
 *  - valeur absente aujourd'hui pour la même fiche EPREL (même numéro d'enregistrement) : conservée avec sa date ;
 *  - modèle absent de la réponse du jour : entrée précédente conservée telle quelle ;
 *  - autre numéro d'enregistrement (nouvelle fiche officielle) : la nouvelle fiche remplace l'ancienne.
 */
export function mergeEprelReleve(prev: EprelReleve | null, fresh: EprelReleve["models"]): { file: EprelReleve; corrected: number } {
  const models: EprelReleve["models"] = {};
  let corrected = 0;
  for (const id of [...new Set([...Object.keys(prev?.models ?? {}), ...Object.keys(fresh)])].sort()) {
    const p = prev?.models[id], f = fresh[id];
    if (!f) { models[id] = p!; continue; }
    if (!p || String(p.registration) !== String(f.registration)) { models[id] = f; continue; }
    const conserves: Record<string, EprelKept> = { ...(p.conserves ?? {}) };
    for (const [k, v] of Object.entries(p.values)) if (!(k in f.values)) conserves[k] ??= { value: v, releve_le: p.checked_at };
    for (const [k, v] of Object.entries(f.values)) {
      const old = k in p.values ? p.values[k] : conserves[k]?.value;
      if (old !== undefined && JSON.stringify(old) !== JSON.stringify(v)) corrected++;
      delete conserves[k];
    }
    const code = f.code ?? p.code;
    models[id] = { registration: f.registration, checked_at: f.checked_at, ...(code ? { code } : {}), values: f.values, ...(Object.keys(conserves).length ? { conserves } : {}) };
  }
  const dates = Object.values(models).map((m) => m.checked_at).sort();
  return { file: { _about: ABOUT, checked_at: dates.at(-1) ?? new Date().toISOString().slice(0, 10), models }, corrected };
}

const fresh60 = (date: string, today: Date) => Math.floor((today.getTime() - new Date(`${date}T00:00:00Z`).getTime()) / 864e5) <= EPREL_RELEVE_MAX_JOURS;

/** Applique ce que la réponse du jour n'a pas donné : modèles non rattachés aujourd'hui et valeurs conservées. */
function applyKept(db: DatabaseSync, stats: Stats, rel: EprelReleve, today: Set<string>, now = new Date(), skip: Set<string> = new Set()): number {
  const known = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((r) => r.id));
  let n = 0;
  for (const [id, m] of Object.entries(rel.models)) {
    if (!known.has(id) || skip.has(id)) continue;
    const url = `https://eprel.ec.europa.eu/screen/product/${GROUP}/${m.registration}`;
    for (const [key, kind, over] of EPREL_KEYS) {
      const v = today.has(id) ? undefined : m.values[key];
      if (v !== undefined && fresh60(m.checked_at, now)) { putEprel(db, stats, id, key, kind, v, url, over, m.checked_at); n++; }
      const c = m.conserves?.[key];
      if (c && !(key in m.values) && fresh60(c.releve_le, now)) { putEprel(db, stats, id, key, kind, c.value, url, over, c.releve_le); n++; }
    }
  }
  return n;
}

/** Exporte les valeurs EPREL présentes dans la base locale vers le fichier versionné, fusionnées avec le relevé précédent. */
export function writeEprelReleve(db: DatabaseSync, root = process.cwd()): number {
  const rows = db.prepare("SELECT model_id, key, value, source_url, checked_at FROM specs WHERE source_name=? ORDER BY model_id, key").all(SOURCE) as { model_id: string; key: string; value: string; source_url: string; checked_at: string }[];
  const models: EprelReleve["models"] = {};
  for (const r of rows) {
    const reg = r.source_url.match(/\/(\d+)$/)?.[1];
    if (!reg) continue;
    const e = (models[r.model_id] ??= { registration: reg, checked_at: r.checked_at, values: {} });
    e.values[r.key] = JSON.parse(r.value);
    if (r.checked_at < e.checked_at) e.checked_at = r.checked_at;
  }
  const { file } = mergeEprelReleve(readEprelReleve(root), models);
  fs.writeFileSync(relevePath(root), JSON.stringify(file, null, 2) + "\n");
  return Object.keys(file.models).length;
}

/** Applique le relevé versionné (mode sans clé). Trop ancien : rien n'est appliqué, la raison est journalisée. */
export function applyEprelReleve(db: DatabaseSync, stats: Stats, root = process.cwd(), today = new Date()): string {
  const f = relevePath(root);
  if (!fs.existsSync(f)) return "EPREL : aucune clé API et aucun relevé versionné — étape ignorée";
  const rel = JSON.parse(fs.readFileSync(f, "utf8")) as EprelReleve;
  const age = Math.floor((today.getTime() - new Date(`${rel.checked_at}T00:00:00Z`).getTime()) / 864e5);
  if (age > EPREL_RELEVE_MAX_JOURS) return `EPREL : relevé du ${rel.checked_at} trop ancien (${age} jours > ${EPREL_RELEVE_MAX_JOURS}) — non appliqué ; clé API à configurer (EPREL_API_KEY)`;
  // Chaque valeur n'est appliquée que si elle a moins de EPREL_RELEVE_MAX_JOURS jours (valeurs conservées comprises).
  const before = stats.updated;
  applyKept(db, stats, rel, new Set(), today);
  const known = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((r) => r.id));
  const n = Object.keys(rel.models).filter((id) => known.has(id)).length;
  return `EPREL sans clé API : relevé versionné du ${rel.checked_at} appliqué à ${n} fiches (${stats.updated - before} valeurs, aucun appel réseau)`;
}

if (/eprel\.ts$/.test(process.argv[1] ?? "") && process.argv.includes("--releve-local")) {
  (async () => {
    const { openDb } = await import("../src/lib/db");
    console.log(`${writeEprelReleve(openDb())} fiches écrites dans data/sources/eprel-releve.json`);
  })();
}
