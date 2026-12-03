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
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { normalize } from "../src/lib/text";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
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

async function json<T>(url: string, referer: string): Promise<T> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", Referer: referer }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
}

export async function fetchEprel(): Promise<EprelRecord[]> {
  const out: EprelRecord[] = [];
  for (let page = 1; page <= 60; page++) {
    const j = await json<{ size: number; hits: EprelRecord[] }>(`https://eprel.ec.europa.eu/api/products/${GROUP}?_page=${page}&_limit=100`, `https://eprel.ec.europa.eu/screen/product/${GROUP}`);
    out.push(...j.hits);
    if (out.length >= j.size || !j.hits.length) break;
    await new Promise((r) => setTimeout(r, 800));
  }
  return out.filter((h) => h.deviceType === "SMARTPHONE");
}

export async function importEprel(db: DatabaseSync, stats: Stats) {
  const records = await fetchEprel();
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
    const html = await (await fetch("https://support.apple.com/fr-fr/108044", { headers: { "User-Agent": UA, "Accept-Language": "fr-FR" } })).text();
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
      "https://data.anfr.fr/d4c/api/records/1.0/search/?dataset=das-telephonie-mobile&rows=5000", "https://data.anfr.fr/");
    for (const { fields } of anfr.records) {
      const { name, codes } = parseAnfrModel(fields.modele ?? "");
      if (!codes.length) continue;
      const id = findByName(brandsFor(fields.marque), name);
      for (const c of codes) add(c, id);
    }
  } catch (e) { stats.notes.push(`données ANFR indisponibles (${(e as Error).message})`); }

  // 4. Xiaomi, REDMI, POCO : références des étiquettes et fiches officielles (fichier versionné)
  //    et Google : numéros de modèle européens des guides réglementaires officiels.
  const known = new Set(models.map((m) => m.id));
  for (const file of ["xiaomi-eprel-codes.json", "google-eprel-codes.json"]) {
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
    const id = codeToModel.get(codeKey(r.modelIdentifier)) ?? (brands.length ? findByName(brands, r.modelIdentifier) : null);
    if (!id) { unmatched++; continue; }
    // Plusieurs fiches pour un modèle (variantes régionales) : celle vendue dans toute l'UE, sinon la plus récente.
    const prev = chosen.get(id);
    const score = (x: EprelRecord) => (x.availabilityInEUEEACountries === "ALL" ? 1e9 : 0) + Number(x.eprelRegistrationNumber);
    if (!prev || score(r) > score(prev)) chosen.set(id, r);
  }

  const today = new Date().toISOString().slice(0, 10);
  const put = (id: string, key: string, kind: "annonce" | "mesure", value: unknown, url: string, overwriteOfficial: boolean) => {
    if (value === null || value === undefined) return;
    const prev = db.prepare("SELECT level FROM specs WHERE model_id=? AND key=? AND kind=?").get(id, key, kind) as { level: string } | undefined;
    if (prev && !overwriteOfficial) return; // une valeur déjà relevée (fiche constructeur, Icecat) reste prioritaire
    db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,?,?,?,?,'officiel')
      ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url,
      checked_at=excluded.checked_at, level='officiel'`).run(id, key, JSON.stringify(value), kind, SOURCE, url, today);
    stats.updated++;
  };
  // Garde-fous : (1) capacité « nominale » EPREL cohérente avec la capacité publiée par le fabricant (la nominale est
  // en général 2 à 5 % sous la capacité « typique ») ; (2) valeurs strictement identiques déclarées pour plusieurs
  // modèles différents (copie d'une fiche à l'autre) : écartées, faute de pouvoir savoir laquelle est juste.
  const sig = (r: EprelRecord) => `${r.supplierOrTrademark}|${r.ratedBatteryCapacity}|${r.batteryEndurancePerCycleInHours}`;
  const sigCount = new Map<string, Set<string>>();
  for (const [id, r] of chosen) sigCount.set(sig(r), new Set([...(sigCount.get(sig(r)) ?? []), id]));
  let rejected = 0;
  for (const [id, r] of [...chosen]) {
    const known = db.prepare("SELECT value FROM specs WHERE model_id=? AND key='battery_mah' AND kind='annonce'").get(id) as { value: string } | undefined;
    const typical = known ? Number(JSON.parse(known.value)) : null;
    const ratio = typical && r.ratedBatteryCapacity ? r.ratedBatteryCapacity / typical : 1;
    const copied = (sigCount.get(sig(r))?.size ?? 0) > 1;
    if (ratio < 0.88 || ratio > 1.05 || copied) {
      chosen.delete(id);
      rejected++;
      stats.notes.push(`fiche EPREL écartée pour ${id} (${r.modelIdentifier}) : ${copied ? "valeurs identiques à d'autres modèles" : `capacité ${r.ratedBatteryCapacity} mAh incohérente avec ${typical} mAh publiés`}`);
    }
  }

  for (const [id, r] of chosen) {
    const url = `https://eprel.ec.europa.eu/screen/product/${GROUP}/${r.eprelRegistrationNumber}`;
    // Autonomie selon le protocole commun de l'étiquette : la seule mesure comparable entre toutes les marques.
    put(id, "autonomy_h", "mesure", r.batteryEndurancePerCycleInHours, url, true);
    put(id, "battery_mah", "annonce", r.ratedBatteryCapacity, url, false);
    put(id, "eu_battery_cycles", "annonce", r.batteryEnduranceInCycles ? r.batteryEnduranceInCycles * 100 : null, url, true);
    put(id, "eu_repairability", "annonce", r.repairabilityClass, url, true);
    put(id, "eu_drop_class", "annonce", r.repeatedFreeFallReliabilityClass, url, true);
    put(id, "eu_update_years", "annonce", r.minYearsSoftwareUpdates, url, true);
    put(id, "eu_energy_class", "annonce", r.energyClass, url, true);
    put(id, "ip", "annonce", r.ingressProtectionRating, url, false);
  }
  if (process.env.EPREL_DEBUG) for (const [id, r] of chosen) stats.notes.push(`  ${id} ← ${r.supplierOrTrademark} ${r.modelIdentifier} (${r.ratedBatteryCapacity} mAh, ${r.batteryEndurancePerCycleInHours} h)`);
  stats.notes.push(`${records.length} fiches smartphone EPREL ; ${chosen.size} modèles du catalogue rattachés ; ${unmatched} fiches sans correspondance certaine (ignorées) ; ${rejected} écartées par les garde-fous ; ${codeToModel.size} codes connus`);
}
