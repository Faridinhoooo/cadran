/* eslint-disable @typescript-eslint/no-explicit-any -- JSON externes non typés (API publiques, pages boutiques) */
/**
 * Import réexécutable du catalogue.
 *   npm run import                 → toutes les sources
 *   npm run import -- --only=offers  (brands,eol,editorial,specs,media,offers)
 *   npm run import -- --refresh-media
 *
 * Idempotent : chaque enregistrement a un identifiant stable (slug, id d'offre), les UPSERT
 * mettent à jour sans dupliquer. Les offres d'une source qui ne sont plus vues sont marquées
 * indisponibles (elles sortent des recommandations, la fiche reste consultable).
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { finalizeForDeploy, openDb } from "../src/lib/db";
import { importEprel } from "./eprel";
import { auditCatalog } from "./audit";
import { evaluateEligibility, readPatchProofs } from "./eligibility";
import { mergeAcquiredProofs, mergeAcquiredSupport, pageCache, restoreAcquiredSupport, readOfferSnapshot, readSourceSnapshot, writeOfferSnapshot, writeSourceSnapshot, PROTECTED_OFFER_SOURCES } from "./last-valid";
import { writePublicationStatus } from "../src/lib/validation-data";
import { importReleves, importTableau, TABLEAU_SOURCE } from "./tableau";
import { isExcludedBrand } from "../src/lib/brand-policy";
import { modelSlug, normalize, slugify } from "../src/lib/text";
import { chipIndexes, chipScore, tierFromScore, type ChipMeasures } from "../src/lib/chips";
import { fetchIcecat, importIcecat, mapIcecat } from "./icecat";
import { assertAllowed, botUserAgent } from "../src/lib/user-agent";
import { importXiaomiArchive } from "./xiaomi-archive";
import { suspectSpecs } from "./spec-guard";
import { applyCorrections, readCorrections } from "./corrections";
import { applyVerifiedConfigs, readVerifiedConfigs } from "./configurations";
import { applySupportComplements, readSupportComplements } from "./support-complements";
import { convertPhotos } from "./photos-webp";
import { unexplainedBrandLosses } from "../src/lib/published-brands";
import { OFFICIAL_URL } from "../src/lib/site-config";
import { ebayConfigured, importEbayUsed } from "./ebay";
import { OFFER_ADAPTERS } from "./offer-adapters";
import { applyShippingPolicy, loadShippingPolicies } from "./shipping";
import { loadObservationsIntoDb } from "./prix/charger";
import { importFreePhotos } from "./free-photos";
import { configuredFeeds, downloadFeed, feedToOffers, loadAdvertiserRules, parseFeed, saveFeedImages, setAsideCsv, type SetAside } from "./feeds";
import { importValidatedMatches, recordProposals } from "./feed-matching";
import { fetchOppoOverview, fetchOppoSpecs, oppoConfigMerges, oppoInventory, parseOppoSpecs, parseSupervoocW } from "./oppo";
import { honorInventory, parseHonorSpecs, refreshHonorCache } from "./honor";
import { fetchRealmeSpecs, parseRealmeSpecs, realmeInventory } from "./realme";
import { ASUS_MODELS, fetchAsusSpecs, parseAsusSpecs } from "./asus";
import { importAppleSpecs, importGoogleSpecs, importGoogleSupport, importSamsungSpecs, importXiaomiSecurity, importPstiSecurity, importOfficialReleaseDates, verifyAppleNoDeadline, upsertSpec } from "./official";

const ROOT = process.cwd();

// Clés privées : .env.local (ignoré par git, jamais envoyé au navigateur). Les variables déjà définies priment.
for (const f of [".env.local", ".env"]) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}
const SRC = path.join(ROOT, "data", "sources");
// Client identifié avec un moyen de contact (politique Wikimedia) : utilisé pour Wikimedia Commons et les sources ouvertes.
const UA = botUserAgent();
const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const want = (s: string) => !only || only.includes(s);
const refreshMedia = args.includes("--refresh-media");

const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8"));

async function get(url: string): Promise<string> {
  assertAllowed(url); // jamais de requête vers un domaine qui refuse les robots, jamais d'identité de navigateur
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9" },
    redirect: "follow",
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

export function startRun(db: DatabaseSync, source: string) {
  const r = db.prepare("INSERT INTO import_runs (source, started_at, status) VALUES (?, ?, 'en_cours')").run(source, now());
  const id = Number(r.lastInsertRowid);
  const stats = { added: 0, updated: 0, notes: [] as string[] };
  return {
    stats,
    finish(status = "ok") {
      db.prepare("UPDATE import_runs SET finished_at=?, status=?, added=?, updated=?, notes=? WHERE id=?").run(
        now(), status, stats.added, stats.updated, stats.notes.join("\n").slice(0, 4000), id,
      );
      console.log(`[${source}] ${status} — ajoutés ${stats.added}, mis à jour ${stats.updated}${stats.notes.length ? ` — ${stats.notes.length} note(s)` : ""}`);
    },
  };
}

// ───────────────────────── Marques ─────────────────────────
function importBrands(db: DatabaseSync) {
  const run = startRun(db, "marques");
  const { brands } = readJson("brands.json");
  const st = db.prepare(`INSERT INTO brands (id, name, parent_id, origin_country, origin_note, owner_group, headquarters, source_url, aliases)
    VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, parent_id=excluded.parent_id,
    origin_country=excluded.origin_country, origin_note=excluded.origin_note, owner_group=excluded.owner_group,
    headquarters=excluded.headquarters, source_url=excluded.source_url, aliases=excluded.aliases`);
  for (const b of brands) {
    if (isExcludedBrand(b.id)) continue;
    st.run(b.id, b.name, b.parent_id ?? null, b.origin_country, b.origin_note ?? null, b.owner_group, b.headquarters ?? null, b.source_url, JSON.stringify(b.aliases ?? []));
    run.stats.updated++;
  }
  run.finish();
}

// ───────────────────────── Modèles ─────────────────────────
interface ModelInput {
  brand: string;
  brandName: string;
  name: string;
  series: string;
  os: "ios" | "android";
  form: string;
  release: string | null;
  releaseSource: string;
  frStatus: "confirme" | "a_verifier";
  frSource?: string | null;
  discontinued?: boolean;
  releaseLevel?: "communautaire" | "editorial" | "officiel";
  /** Identifiant imposé (offre rejouée : celui de la fiche d'origine, même si son nom officiel a changé depuis). */
  id?: string;
}

function upsertModel(db: DatabaseSync, m: ModelInput, stats: { added: number; updated: number }): string {
  const id = m.id ?? modelSlug(m.brandName, m.name);
  const seriesId = `${m.brand}-${slugify(m.series)}`;
  db.prepare("INSERT INTO series (id, brand_id, name) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name").run(seriesId, m.brand, m.series);
  const exists = db.prepare("SELECT fr_status FROM models WHERE id=?").get(id) as { fr_status: string } | undefined;
  const family = m.name.replace(/\s+(4G|5G)$/i, "");
  if (exists) {
    // On ne rétrograde jamais un statut « confirmé » obtenu par une autre source (ex. boutique FR).
    const fr = exists.fr_status === "confirme" ? "confirme" : m.frStatus;
    db.prepare(`UPDATE models SET series_id=?, name=?, family=?, os=?, form_factor=?, fr_status=?, fr_source=COALESCE(?, fr_source),
      discontinued=?, updated_at=? WHERE id=?`).run(seriesId, m.name, family, m.os, m.form, fr, m.frSource ?? null, m.discontinued ? 1 : 0, now(), id);
    // Une date relevée sur une source officielle n'est jamais écrasée par une source moins fiable.
    if (m.release)
      db.prepare(`UPDATE models SET release_date=?, release_scope='monde', release_source=?, release_level=? WHERE id=? AND release_level <> 'officiel'`).run(
        m.release, m.releaseSource, m.releaseLevel ?? "communautaire", id,
      );
    stats.updated++;
  } else {
    db.prepare(`INSERT INTO models (id, brand_id, series_id, name, family, os, form_factor, release_date, release_scope, release_source,
      fr_status, fr_source, discontinued, created_at, updated_at, release_level) VALUES (?,?,?,?,?,?,?,?, 'monde', ?,?,?,?,?,?,?)`).run(
      id, m.brand, seriesId, m.name, family, m.os, m.form, m.release, m.releaseSource, m.frStatus, m.frSource ?? null, m.discontinued ? 1 : 0, now(), now(),
      m.releaseLevel ?? "communautaire",
    );
    stats.added++;
  }
  return id;
}

const EOL_PRODUCTS: Record<string, { brand: string; brandName: string }> = {
  iphone: { brand: "apple", brandName: "Apple" },
  "samsung-mobile": { brand: "samsung", brandName: "Samsung" },
  pixel: { brand: "google", brandName: "Google" },
  oneplus: { brand: "oneplus", brandName: "OnePlus" },
  "motorola-mobility": { brand: "motorola", brandName: "Motorola" },
  fairphone: { brand: "fairphone", brandName: "Fairphone" },
  nokia: { brand: "nokia", brandName: "Nokia" },
};

/** Règles documentées d'exclusion : séries non distribuées en France ou appareils qui ne sont pas des téléphones. */
function excludedFromFrance(product: string, label: string): string | null {
  if (/\b(pad|tablet)\b/i.test(label)) return "tablette";
  if (product === "samsung-mobile") {
    if (/^Galaxy [MFC]\d/i.test(label) || /^W\d/i.test(label)) return "série Samsung non distribuée en France (M, F, C, W)";
  }
  if (product === "motorola-mobility") {
    if (/Play|Stylus|Power 5G \(|G Power \(|Moto G \(20|Moto G 5G \(|edge 20\d\d|Edge \(2023\)|Edge\+ \(2023\)|razr\+|Razr \d{4}|Razr \(2023\)|razr Ultra 20|Razr Ultra 20|G53J|G53Y|G64Y|Razr 50d|Razr 60d|Edge 60 Stylus|razr Fold 2026/i.test(label))
      return "modèle Motorola destiné à un autre marché (États-Unis, Japon, Inde)";
  }
  if (product === "oneplus" && /^13T$/.test(label)) return "OnePlus 13T commercialisé en Chine";
  return null;
}

function seriesFor(product: string, name: string): { series: string; form: string } {
  const n = name;
  switch (product) {
    case "iphone": {
      if (/Duo/i.test(n)) return { series: "iPhone pliable", form: "pliable" };
      const g = n.match(/iPhone (\d+)/)?.[1];
      return { series: g ? `iPhone ${g}` : "iPhone", form: "classique" };
    }
    case "samsung-mobile":
      if (/Z Fold|TriFold/i.test(n)) return { series: "Galaxy Z Fold", form: "pliable" };
      if (/Z Flip/i.test(n)) return { series: "Galaxy Z Flip", form: "clapet" };
      if (/XCover/i.test(n)) return { series: "Galaxy XCover", form: "durci" };
      if (/Galaxy S/i.test(n)) return { series: "Galaxy S", form: "classique" };
      if (/Galaxy A/i.test(n)) return { series: "Galaxy A", form: "classique" };
      return { series: "Galaxy (autres)", form: "classique" };
    case "pixel":
      if (/Fold/i.test(n)) return { series: "Pixel Fold", form: "pliable" };
      if (/\d+a$/i.test(n)) return { series: "Pixel a", form: "classique" };
      return { series: "Pixel", form: "classique" };
    case "oneplus":
      if (/\d+R$/i.test(n)) return { series: "Série R", form: "classique" };
      return { series: "Série numérotée", form: "classique" };
    case "motorola":
    case "motorola-mobility":
      if (/razr fold/i.test(n)) return { series: "razr", form: "pliable" };
      if (/razr/i.test(n)) return { series: "razr", form: "clapet" };
      if (/edge/i.test(n)) return { series: "edge", form: "classique" };
      if (/thinkphone/i.test(n)) return { series: "ThinkPhone", form: "durci" };
      if (/moto e/i.test(n)) return { series: "moto e", form: "classique" };
      return { series: "moto g", form: "classique" };
    case "nokia":
      if (/XR/i.test(n)) return { series: "Nokia XR", form: "durci" };
      if (/Nokia G/i.test(n)) return { series: "Nokia G", form: "classique" };
      return { series: "Nokia C", form: "classique" };
    case "xiaomi":
      if (/^Redmi Note/i.test(n)) return { series: "REDMI Note", form: "classique" };
      if (/^Redmi A/i.test(n)) return { series: "REDMI A", form: "classique" };
      if (/^Redmi \d+C\b/i.test(n)) return { series: "REDMI C", form: "classique" };
      if (/^Redmi/i.test(n)) return { series: "REDMI", form: "classique" };
      if (/^POCO ([CMXF])/i.test(n)) return { series: `POCO ${n.match(/^POCO ([CMXF])/i)![1].toUpperCase()}`, form: "classique" };
      if (/Ultra/i.test(n)) return { series: "Xiaomi Ultra", form: "classique" };
      if (/^Xiaomi \d+T/i.test(n)) return { series: "Xiaomi T", form: "classique" };
      return { series: "Xiaomi (série numérotée)", form: "classique" };
    default:
      return { series: "Fairphone", form: "classique" };
  }
}

function displayName(product: string, label: string): string {
  if (product === "iphone") return `iPhone ${label}`;
  if (product === "oneplus" && !/^OnePlus/i.test(label)) return `OnePlus ${label}`;
  if (product === "pixel" && !/^Pixel/i.test(label)) return `Pixel ${label}`;
  if (product === "motorola-mobility") return label.replace(/^Motorola Moto /i, "Moto ").replace(/^moto /, "Moto ");
  return label;
}

function versionsRange(s: string | undefined | null): { first: string | null; last: string | null } {
  if (!s) return { first: null, last: null };
  const parts = String(s).split("-").map((x) => x.trim()).filter(Boolean);
  return { first: parts[0] ?? null, last: parts[parts.length - 1] ?? null };
}

async function importEol(db: DatabaseSync) {
  const run = startRun(db, "endoflife.date");
  const specs = readJson("specs.json");
  const policies = specs.policies;
  for (const [product, info] of Object.entries(EOL_PRODUCTS)) {
    if (isExcludedBrand(info.brand)) continue;
    let data: { result: { releases: Record<string, unknown>[]; links: { releasePolicy: string | null; html: string } } };
    try {
      data = JSON.parse(await get(`https://endoflife.date/api/v1/products/${product}/`));
      if (!Array.isArray(data?.result?.releases) || !data.result.releases.length) throw new Error("réponse sans modèles");
      writeSourceSnapshot(`endoflife-${product}`, data, now().slice(0, 10));
    } catch (e) {
      // Source indisponible : dernier relevé valide versionné, pour qu'aucune fiche ne disparaisse.
      const snap = readSourceSnapshot<typeof data>(`endoflife-${product}`);
      run.stats.notes.push(`${product}: ${(e as Error).message}${snap ? ` — dernier relevé valide du ${snap.releve_le} repris` : " — aucun relevé valide conservé"}`);
      if (!snap) continue;
      data = snap.data;
    }
    for (const r of data.result.releases as Record<string, any>[]) {
      if (!r.releaseDate || r.releaseDate < "2023-01-01") continue;
      const excluded = excludedFromFrance(product, r.label);
      if (excluded) {
        run.stats.notes.push(`exclu : ${r.label} (${excluded})`);
        continue;
      }
      const name = displayName(product, r.label);
      const { series, form } = seriesFor(product, name);
      const id = upsertModel(db, {
        brand: info.brand, brandName: info.brandName, name, series, form,
        os: product === "iphone" ? "ios" : "android",
        release: r.releaseDate, releaseSource: `endoflife.date (${data.result.links.html})`,
        frStatus: "a_verifier", discontinued: !!r.isDiscontinued,
      }, run.stats);

      // Suivi logiciel
      const custom = (r.custom ?? {}) as Record<string, string>;
      const vers = versionsRange(custom.supportedIosVersions ?? custom.supportedAndroidVersions ?? custom.supportedOxygenOSVersions);
      const osName = product === "iphone" ? "iOS" : product === "oneplus" && custom.supportedOxygenOSVersions ? "OxygenOS" : "Android";
      const monthPrecision = product === "pixel" || product === "samsung-mobile";
      let policy = { text: null as string | null, url: data.result.links.releasePolicy, years: null as number | null };
      if (product === "iphone") policy = { ...policies.apple, years: null };
      else if (product === "samsung-mobile") {
        const gen = Number(name.match(/S(\d+)|Fold(\d+)|Flip(\d+)/i)?.slice(1).find(Boolean) ?? 0);
        const flagship = /Galaxy S\d+/i.test(name) ? gen >= 24 : /Z (Fold|Flip)/i.test(name) ? gen >= 6 : false;
        policy = flagship ? { ...policies["samsung-flagship-7y"] } : { ...policies["samsung-generic"], years: null };
      } else if (product === "pixel") {
        const gen = Number(name.match(/Pixel (\d+)/)?.[1] ?? 0);
        policy = gen >= 8 || /Fold/.test(name) && gen >= 9 ? { ...policies["google-7y"] } : { ...policies["google-pre8"] };
      } else if (product === "oneplus") policy = { ...policies.oneplus, years: null };
      else if (product === "motorola-mobility") policy = { ...policies.motorola, years: null };
      else if (product === "fairphone") policy = { ...policies.fairphone, years: null };
      else if (product === "nokia") policy = { ...policies.nokia, years: null };

      db.prepare(`INSERT INTO support (model_id, os_launch, os_latest_verified, upgrade_commitment, upgrade_end, upgrade_end_precision,
        security_years, security_end, security_end_precision, security_end_confirmed, source_name, source_url, policy_url, checked_at)
        VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?,?)
        ON CONFLICT(model_id) DO UPDATE SET os_launch=excluded.os_launch, os_latest_verified=excluded.os_latest_verified,
        upgrade_commitment=excluded.upgrade_commitment, upgrade_end=excluded.upgrade_end, upgrade_end_precision=excluded.upgrade_end_precision,
        security_years=excluded.security_years, security_end=excluded.security_end, security_end_precision=excluded.security_end_precision,
        source_name=excluded.source_name, source_url=excluded.source_url, policy_url=excluded.policy_url, checked_at=excluded.checked_at
        WHERE support.level NOT IN ('officiel', 'absence_verifiee')`).run(
        id,
        vers.first ? `${osName} ${vers.first}` : null,
        vers.last ? `${osName} ${vers.last}` : null,
        policy.text,
        r.eoasFrom ?? null,
        r.eoasFrom ? (monthPrecision ? "mois" : "jour") : null,
        policy.years ?? null,
        r.eolFrom ?? null,
        r.eolFrom ? (monthPrecision ? "mois" : "jour") : null,
        "endoflife.date (données communautaires sourcées sur les politiques constructeurs)",
        data.result.links.html,
        policy.url ?? data.result.links.releasePolicy,
        today(),
      );
    }
  }
  run.finish();
}

function importEditorial(db: DatabaseSync) {
  const run = startRun(db, "liste éditoriale");
  const ed = readJson("editorial-models.json");
  const brands = new Map((readJson("brands.json").brands as { id: string; name: string }[]).map((b) => [b.id, b.name]));
  for (const [brand, list] of Object.entries(ed.brands as Record<string, [string, string, string, string][]>)) {
    if (isExcludedBrand(brand)) continue;
    for (const [name, series, date, form] of list) {
      upsertModel(db, {
        brand, brandName: brands.get(brand) ?? brand, name, series, form, os: "android",
        release: date, releaseSource: ed.source_name, frStatus: "a_verifier", releaseLevel: "editorial",
      }, run.stats);
    }
  }
  run.finish();
}

/**
 * Inventaire « Les smartphones en France 2018-2026 » (data/sources/fr-inventory.json) : modèles vendus en France depuis
 * 2023 absents des autres sources. Preuve forte (ANFR, catalogue constructeur France, distribution documentée) : confirmé ;
 * offre de place de marché seule : à vérifier. L'année de sortie seule est conservée (jamais un jour inventé).
 */
function importFrInventory(db: DatabaseSync) {
  const run = startRun(db, "Inventaire France 2018-2026");
  const inv = readJson("fr-inventory.json") as {
    source_name: string;
    models: { brand: string; brandName: string; name: string; series: string; form: string; year: number; frStatus: "confirme" | "a_verifier"; presence: string; presenceDetail: string | null; frSource: string; yearSource: string | null }[];
  };
  const known = new Set((db.prepare("SELECT id FROM brands").all() as { id: string }[]).map((b) => b.id));
  for (const m of inv.models) {
    if (isExcludedBrand(m.brand)) continue;
    if (!known.has(m.brand)) {
      run.stats.notes.push(`marque absente de brands.json, modèle ignoré : ${m.name}`);
      continue;
    }
    upsertModel(db, {
      brand: m.brand, brandName: m.brandName, name: m.name, series: m.series, form: m.form, os: "android",
      release: String(m.year), releaseSource: `Année de sortie indiquée par ${m.yearSource ?? inv.source_name}`,
      frStatus: m.frStatus, frSource: `${m.presence}${m.presenceDetail ? ` (${m.presenceDetail})` : ""} : ${m.frSource}`,
      releaseLevel: "communautaire",
    }, run.stats);
  }
  run.finish();
}

/**
 * Modèles 5G ajoutés après vérification (data/sources/catalog-proofs.json, « additions ») : téléphones encore proposés en
 * France (souvent en reconditionné) mais absents des autres sources, par exemple les iPhone 12 à 14. Seule l'identité est
 * créée ici ; la publication dépend de l'audit (preuve 5G + preuve France), les caractéristiques des sources officielles.
 */
/** Avis des tests publiés (data/sources/reviews.json) : niveaux par source, liens ; le verdict est calculé à l'affichage. */
function importPressReviews(db: DatabaseSync) {
  const run = startRun(db, "Avis des tests publiés");
  const file = path.join(process.cwd(), "data", "sources", "reviews.json");
  db.exec("DELETE FROM press_reviews");
  if (fs.existsSync(file)) {
    const j = JSON.parse(fs.readFileSync(file, "utf8")) as { checked?: string; models: Record<string, { source: string; url: string; checked?: string; photo?: string; video?: string; autonomie?: string }[]> };
    const ok = new Set(["tres_bon", "correct", "faible"]);
    const lvl = (v?: string) => (v && ok.has(v) ? v : null);
    const ins = db.prepare("INSERT OR REPLACE INTO press_reviews (model_id, source, url, photo, video, autonomie, checked_at) VALUES (?,?,?,?,?,?,?)");
    for (const [id, list] of Object.entries(j.models)) {
      if (!db.prepare("SELECT 1 FROM models WHERE id=?").get(id)) { run.stats.notes.push(`avis des tests : fiche absente ${id}`); continue; }
      for (const r of list) {
        if (!/^https:\/\//.test(r.url)) { run.stats.notes.push(`avis sans lien ignoré : ${id} / ${r.source}`); continue; }
        ins.run(id, r.source, r.url, lvl(r.photo), lvl(r.video), lvl(r.autonomie), r.checked ?? j.checked ?? null);
        run.stats.updated++;
      }
    }
  }
  run.finish();
}

function importVerifiedAdditions(db: DatabaseSync) {
  const run = startRun(db, "Ajouts vérifiés (5G, France)");
  const file = path.join(process.cwd(), "data", "sources", "catalog-proofs.json");
  const adds = fs.existsSync(file) ? ((JSON.parse(fs.readFileSync(file, "utf8")).additions ?? []) as { id: string; brand: string; brandName: string; name: string; series: string; form: string; os: "ios" | "android"; release: string | null; source: string }[]) : [];
  for (const a of adds) {
    if (isExcludedBrand(a.brand)) continue;
    const id = upsertModel(db, {
      brand: a.brand, brandName: a.brandName, name: a.name, series: a.series, form: a.form, os: a.os,
      release: a.release, releaseSource: `Année de commercialisation publiée par le constructeur : ${a.source}`, frStatus: "a_verifier", releaseLevel: "officiel",
    }, run.stats);
    if (id !== a.id) run.stats.notes.push(`identifiant ${id} différent de ${a.id} : vérifier le fichier de preuves`);
  }
  run.finish();
}

function importSpecs(db: DatabaseSync) {
  const run = startRun(db, "caractéristiques constructeur");
  const s = readJson("specs.json");
  const fields: string[] = s.fields;
  const upsert = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at) VALUES (?,?,?,'annonce',?,?,NULL)
    ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url
    WHERE specs.level = 'editorial'`);
  for (const [id, values] of Object.entries(s.models as Record<string, unknown[]>)) {
    const model = db.prepare("SELECT brand_id FROM models WHERE id=?").get(id) as { brand_id: string } | undefined;
    if (!model) {
      run.stats.notes.push(`fiche absente pour ${id}`);
      continue;
    }
    const url = s.brand_spec_urls[model.brand_id] ?? null;
    fields.forEach((f, i) => {
      const v = values[i];
      if (v === null || v === undefined || f === "storage") return;
      upsert.run(id, f, JSON.stringify(v), s.source_name, url);
    });
    const chip = values[fields.indexOf("chip")] as string | null;
    const idx = chipIndexes(readJson("chip-scores.json") as { mesures: ChipMeasures });
    const sc = chip ? chipScore(chip, idx.general) : null;
    if (sc !== null) {
      upsert.run(id, "chip_score", JSON.stringify(sc), "Indice PickJust de puissance des puces (indicatif)", null);
      upsert.run(id, "chip_tier", JSON.stringify(tierFromScore(sc)), "Indice PickJust de puissance des puces (indicatif)", null);
      const gm = chipScore(chip, idx.gaming);
      if (gm !== null) upsert.run(id, "chip_gaming", JSON.stringify(gm), "Indice PickJust de puissance des puces (indicatif)", null);
    }
    const ram = values[fields.indexOf("ram_gb")] as number | null;
    for (const gb of (values[fields.indexOf("storage")] as number[]) ?? []) {
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ram_gb=COALESCE(excluded.ram_gb, ram_gb)").run(`${id}-${gb}`, id, gb, ram);
    }
    run.stats.updated++;
  }
  run.finish();
}

// ───────────────────────── Médias (Wikimedia Commons) ─────────────────────────
const BAD_WORDS = /dummy|maquette|mock-?up|leak|concept|render|prototype|logo|box|boite|boîte|boot|screen|unboxing|about|settings|packag|receipt|store|keynote|event|\band\b|\bvs\b|comparison|case|coque|charger|cable|wallpaper|camera sample|sample|photo taken|shot on|taken with|chart|diagram|icon/i;
const OK_LICENSE = /^(CC0|Public domain|CC BY(-SA)? [\d.]+|CC BY(-SA)?)/i;
const SUFFIXES = ["pro", "plus", "max", "ultra", "fe", "lite", "mini", "edge", "fold", "flip", "a", "e", "xl", "neo", "s", "5g"];

function stripHtml(s: string) {
  return s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function fileMatchesModel(title: string, modelName: string): boolean {
  const t = ` ${normalize(title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""))} `;
  const m = normalize(modelName.replace(/^(Samsung|Apple|Google|Xiaomi|OPPO|HONOR|Sony|ASUS|Huawei|Crosscall|TCL)\s+/i, ""));
  const idx = t.indexOf(` ${m} `);
  if (idx < 0) return false;
  // Refuse « iPhone 15 Pro » quand on cherche « iPhone 15 »
  const after = t.slice(idx + m.length + 2).split(" ")[0];
  if (SUFFIXES.includes(after) && !m.split(" ").includes(after)) return false;
  return !BAD_WORDS.test(title);
}

function viewOf(title: string): string {
  if (/back|rear|arri|dos|verso/i.test(title)) return "dos";
  if (/front|face|avant/i.test(title)) return "face";
  if (/side|profil|edge view|thickness/i.test(title)) return "profil";
  return "autre";
}

async function importMedia(db: DatabaseSync) {
  const run = startRun(db, "Wikimedia Commons");
  const models = db.prepare(`SELECT m.id, m.name, m.release_date, b.name AS brand FROM models m JOIN brands b ON b.id=m.brand_id WHERE m.is_test=0`).all() as { id: string; name: string; brand: string; release_date: string | null }[];
  const recent = new Set(
    (db.prepare("SELECT DISTINCT model_id FROM media WHERE provider='Wikimedia Commons' AND checked_at > ?").all(new Date(Date.now() - 30 * 864e5).toISOString()) as { model_id: string }[]).map((r) => r.model_id),
  );
  // Détouré = image PNG/WebP (fond transparent) ; une photo JPEG est le plus souvent prise en magasin ou à la main.
  const ins = db.prepare(`INSERT INTO media (model_id, kind, view, url, thumb_url, color, license, author, source_url, provider, checked_at, uploaded_at, quality)
    VALUES (?, 'photo', ?, ?, ?, NULL, ?, ?, ?, 'Wikimedia Commons', ?, ?, CASE WHEN lower(?3) LIKE '%.png' OR lower(?3) LIKE '%.webp' THEN 'detoure' ELSE 'photo' END) ON CONFLICT(model_id, url) DO UPDATE SET checked_at=excluded.checked_at, license=excluded.license, author=excluded.author`);
  const todo = models.filter((m) => refreshMedia || !recent.has(m.id));
  let i = 0;
  let failures = 0;
  async function worker() {
    while (i < todo.length) {
      const m = todo[i++];
      const base = m.name.startsWith(m.brand) ? m.name : `${m.brand} ${m.name}`;
      const cats = [...new Set([base, m.name, m.name.replace(/^iPhone/, "IPhone")])].map((c) => `Category:${c.replace(/^iPhone/, "IPhone")}`);
      let found = 0;
      // On repart de zéro pour ce modèle : les photos qui ne passent plus les filtres disparaissent.
      db.prepare("DELETE FROM media WHERE model_id=? AND provider='Wikimedia Commons'").run(m.id);
      // Une photo envoyée avant la sortie montre souvent une maquette ou une fuite : exclue.
      const notBefore = m.release_date ? new Date(`${m.release_date.length === 7 ? m.release_date + "-01" : m.release_date}T00:00:00Z`) : null;
      for (const cat of cats) {
        if (found) break;
        const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=categorymembers&gcmtitle=${encodeURIComponent(cat)}&gcmtype=file&gcmlimit=40&prop=imageinfo&iiprop=url|extmetadata|mime|timestamp&iiurlwidth=640&iiextmetadatafilter=LicenseShortName|Artist`;
        let json: any = null;
        for (let attempt = 0; attempt < 4 && !json; attempt++) {
          try {
            json = JSON.parse(await get(url));
          } catch (e) {
            failures++;
            if (attempt === 3) run.stats.notes.push(`${cat} : ${(e as Error).message}`);
            await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
          }
        }
        if (!json) continue;
        const pages = Object.values(json?.query?.pages ?? {}) as any[];
        const scored = pages
          .filter((p) => p.imageinfo?.[0] && /image\/(jpeg|png|webp)/.test(p.imageinfo[0].mime))
          .filter((p) => fileMatchesModel(p.title, m.name))
          .filter((p) => !notBefore || new Date(p.imageinfo[0].timestamp) >= notBefore)
          .map((p) => ({ p, view: viewOf(p.title) }))
          .sort((a, b) => (a.view === "autre" ? 1 : 0) - (b.view === "autre" ? 1 : 0));
        for (const { p, view } of scored.slice(0, 4)) {
          const ii = p.imageinfo[0];
          const lic = ii.extmetadata?.LicenseShortName?.value ?? "";
          if (!OK_LICENSE.test(lic)) continue;
          ins.run(m.id, view, ii.url, ii.thumburl ?? ii.url, lic, stripHtml(ii.extmetadata?.Artist?.value ?? "") || null, ii.descriptionurl, now(), ii.timestamp ?? null);
          found++;
        }
      }
      if (found) run.stats.added++;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  await Promise.all([worker(), worker()]);
  run.stats.notes.push(`${todo.length} modèles interrogés, ${failures} requêtes en erreur`);
  run.finish();
}

// ───────────────────────── Offres ─────────────────────────
export interface OfferInput {
  /** Date ISO du relevé initial, obligatoire pour les offres manuelles. */
  checkedAt?: string;
  id: string;
  modelId: string;
  /** 0 = capacité non précisée par la source (prix de départ) : jamais attribuée à une capacité. */
  storageGb: number;
  capacityStatus?: "confirmee" | "prix_de_depart";
  condition: "neuf" | "reconditionne";
  seller: string;
  platform: string | null;
  price: number;
  /** null = inconnu. 0 uniquement si la gratuité est explicitement annoncée par le vendeur. */
  shipping: number | null;
  shippingStatus: "gratuite_annoncee" | "payante" | "inconnue";
  shippingNote: string | null;
  mandatoryFees: number | null;
  stock: "en_stock" | "rupture" | "inconnu";
  color: string | null;
  grade: string | null;
  batteryNote: string | null;
  warranty: string | null;
  returnsPolicy: string | null;
  url: string;
  source: string;
  /** Devise (EUR par défaut). */
  currency?: string;
  /** Condition attachée au prix (reprise, forfait, coupon, nouveau client) ; absent = prix public. */
  priceConditions?: string | null;
  /** Variante exacte telle que nommée par le vendeur (coloris, RAM + stockage, code fabricant). */
  variantLabel?: string | null;
  /** Mémoire vive de la variante relevée, si le vendeur la donne. */
  ramGb?: number | null;
  /** Si le modèle n'est pas encore référencé, la boutique française suffit à créer sa fiche. */
  create?: { brand: string; brandName: string; name: string; product: string; os: "ios" | "android" };
}

/**
 * Enregistre le relevé RÉUSSI d'une source. Appelée uniquement après une lecture complète :
 * en cas d'échec, rien n'est modifié (dernier relevé et sa date conservés).
 */
export function saveOffers(db: DatabaseSync, source: string, offers: OfferInput[], stats: { added: number; updated: number; notes: string[] }, opts: { asOf?: string } = {}) {
  if (!offers.length) throw new Error("aucune offre lue : relevé considéré en échec, données précédentes conservées");
  // Rejeu du dernier relevé valide (opts.asOf) : ajout seulement, à la date de ce relevé, offres indisponibles (aucun prix
  // affiché), jamais d'écrasement d'une offre ou d'une preuve plus récente.
  const replay = opts.asOf;
  const collectedAt = replay ?? now();
  // Les offres de la source non revues dans ce relevé réussi passent indisponibles.
  if (!replay) db.prepare("UPDATE offers SET available=0 WHERE source=? AND is_test=0").run(source);
  const shippingPolicy = loadShippingPolicies()[source];
  for (const raw of offers) {
    const stamp = source === "manuel" ? raw.checkedAt : collectedAt;
    if (!stamp || (source === "manuel" && (!Number.isFinite(Date.parse(stamp)) || new Date(stamp).toISOString() !== stamp || stamp > collectedAt))) {
      stats.notes.push("Date de relevé invalide ou absente : " + raw.id);
      continue;
    }
    const o = applyShippingPolicy(raw, shippingPolicy);
    if (o.create && isExcludedBrand(o.create.brand)) continue;
    const model = db.prepare("SELECT id, brand_id FROM models WHERE id=?").get(o.modelId) as { id: string; brand_id: string } | undefined;
    if (model && isExcludedBrand(model.brand_id)) continue;
    if (!model) {
      if (!o.create) {
        stats.notes.push(`offre ignorée, modèle inconnu : ${o.modelId} ${o.storageGb} Go`);
        continue;
      }
      const { series, form } = seriesFor(o.create.product, o.create.name);
      upsertModel(db, {
        brand: o.create.brand, brandName: o.create.brandName, name: o.create.name, series, form, os: o.create.os,
        release: null, releaseSource: "Date de lancement non renseignée (modèle découvert dans une boutique française)",
        id: o.modelId, frStatus: "confirme", frSource: replay ? `Vendu par ${o.seller} en France, relevé du ${stamp.slice(0, 10)} (${o.url})` : o.url,
      }, { added: 0, updated: 0 });
      stats.notes.push(`fiche créée depuis la boutique : ${o.create.name}`);
    }
    const configId = `${o.modelId}-${o.storageGb}`;
    db.prepare("INSERT INTO configs (id, model_id, storage_gb) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING").run(configId, o.modelId, o.storageGb);
    // Une offre française établit la vente en France à la date du relevé, pas la date de lancement.
    db.prepare(`UPDATE models SET fr_status='confirme', fr_source=? WHERE id=?${replay ? " AND fr_status<>'confirme'" : ""}`).run(`Vendu par ${o.seller} en France, relevé du ${stamp.slice(0, 10)} (${o.url})`, o.modelId);
    const exists = db.prepare("SELECT 1 FROM offers WHERE id=?").get(o.id);
    if (replay && exists) continue;
    db.prepare(`INSERT INTO offers (id, config_id, condition, seller, platform, price, mandatory_fees, shipping, color, grade, battery_note,
      warranty, returns_policy, url, available, checked_at, source, is_test, market, stock, shipping_status, shipping_note, capacity_status, first_seen_at, is_demo,
      currency, price_conditions, variant_label, ram_gb)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,'FR',?,?,?,?,?,0,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET config_id=excluded.config_id, price=excluded.price, mandatory_fees=excluded.mandatory_fees, shipping=excluded.shipping,
      color=excluded.color, grade=excluded.grade, battery_note=excluded.battery_note, warranty=excluded.warranty,
      returns_policy=excluded.returns_policy, url=excluded.url, available=excluded.available, checked_at=excluded.checked_at,
      stock=excluded.stock, shipping_status=excluded.shipping_status, shipping_note=excluded.shipping_note, capacity_status=excluded.capacity_status,
      currency=excluded.currency, price_conditions=excluded.price_conditions, variant_label=excluded.variant_label, ram_gb=excluded.ram_gb`).run(
      o.id, configId, o.condition, o.seller, o.platform, o.price, o.mandatoryFees, o.shipping, o.color, o.grade, o.batteryNote,
      o.warranty, o.returnsPolicy, o.url, replay || o.stock === "rupture" ? 0 : 1, stamp, source,
      o.stock, o.shippingStatus, o.shippingNote, o.capacityStatus ?? "confirmee", stamp,
      o.currency ?? "EUR", o.priceConditions ?? null, o.variantLabel ?? null, o.ramGb ?? null,
    );
    if (exists) stats.updated++;
    else stats.added++;
  }
}

/** Relevé réussi d'une boutique protégée : enregistré comme dernier relevé valide (imports locaux seulement). */
function rememberOffers(source: string, offers: OfferInput[]) {
  writeOfferSnapshot(source, offers, now().slice(0, 10));
}

/**
 * Relevé en échec : rejoue le dernier relevé valide versionné, pour qu'aucun smartphone déjà vérifié ne disparaisse
 * (la base de production est reconstruite de zéro à chaque build). Aucun prix n'est affiché pour ces offres.
 */
export function keepLastValidOffers(db: DatabaseSync, source: string, stats: { added: number; updated: number; notes: string[] }) {
  if (!(PROTECTED_OFFER_SOURCES as readonly string[]).includes(source)) return;
  const snap = readOfferSnapshot<OfferInput>(source);
  if (!snap?.offres.length) { stats.notes.push("aucun relevé valide conservé pour cette source"); return; }
  const before = stats.added;
  saveOffers(db, source, snap.offres, stats, { asOf: `${snap.releve_le}T00:00:00.000Z` });
  stats.notes.push(`dernier relevé valide du ${snap.releve_le} repris : ${stats.added - before} offre(s) conservée(s) comme preuve de vente et adresse des fiches officielles, sans prix affiché`);
}

function plainText(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;| /g, " ").replace(/\s+/g, " ");
}

function appleModelId(label: string): string {
  // « Air » est référencé « iPhone 17 Air » par endoflife.date
  const l = label.trim().replace(/^Air$/i, "17 Air");
  return modelSlug("Apple", `iPhone ${l}`);
}

async function importAppleStore(db: DatabaseSync) {
  const run = startRun(db, "Apple Store FR (neuf)");
  try {
    const buy = await get("https://www.apple.com/fr/shop/buy-iphone");
    const families = [...new Set(buy.match(/\/fr\/shop\/buy-iphone\/iphone-[a-z0-9-]+/g) ?? [])];
    const offers = new Map<string, OfferInput>();
    for (const fam of families) {
      const url = `https://www.apple.com${fam}`;
      const html = await get(url);
      const freeShipping = /Livraison gratuite/i.test(html);
      const metrics = html.match(/<script type="application\/json" id="metrics">([\s\S]*?)<\/script>/)?.[1];
      if (!metrics) {
        run.stats.notes.push(`pas de données produit : ${url}`);
        continue;
      }
      const products = (JSON.parse(metrics).data?.products ?? []) as { name: string; price: { fullPrice: number }; partNumber: string }[];
      for (const p of products) {
        const m = p.name.replace(/ /g, " ").match(/^iPhone (.+?) (\d+)(GB|TB) (.+)$/);
        if (!m || !p.price?.fullPrice) continue;
        const gb = Number(m[2]) * (m[3] === "TB" ? 1024 : 1);
        const modelId = appleModelId(m[1]);
        const key = `${modelId}-${gb}`;
        const prev = offers.get(key);
        if (prev && prev.price <= p.price.fullPrice) continue;
        offers.set(key, {
          id: `apple-store-fr:${key}`, modelId, storageGb: gb, condition: "neuf", seller: "Apple", platform: "apple.com/fr",
          price: p.price.fullPrice, shipping: freeShipping ? 0 : null, shippingStatus: freeShipping ? "gratuite_annoncee" : "inconnue",
          shippingNote: freeShipping ? "« Livraison gratuite » affiché sur la page Apple" : null, mandatoryFees: 0, stock: "inconnu",
          color: m[4], grade: null, batteryNote: null, warranty: null, returnsPolicy: null, url, source: "apple-store-fr",
          create: { brand: "apple", brandName: "Apple", name: `iPhone ${m[1].replace(/^Air$/i, "17 Air")}`, product: "iphone", os: "ios" },
        });
      }
    }
    saveOffers(db, "apple-store-fr", [...offers.values()], run.stats);
    rememberOffers("apple-store-fr", [...offers.values()]);
    run.finish();
  } catch (e) {
    run.stats.notes.push((e as Error).message);
    keepLastValidOffers(db, "apple-store-fr", run.stats);
    run.finish("echec");
  }
}

async function importAppleRefurb(db: DatabaseSync) {
  const run = startRun(db, "Apple reconditionné FR");
  const url = "https://www.apple.com/fr/shop/refurbished/iphone";
  try {
    const html = await get(url);
    const text = plainText(html);
    const freeShipping = /Livraison gratuite/i.test(text);
    const json = html.match(/window\.REFURB_GRID_BOOTSTRAP\s*=\s*(\{[\s\S]*?\});\s*<\/script>/)?.[1];
    let tiles: any[] = [];
    if (json) tiles = JSON.parse(json).tiles ?? [];
    else {
      // Repli : extraire le tableau « tiles » directement
      const start = html.indexOf('"tiles":[');
      if (start >= 0) {
        let depth = 0, end = start + 8;
        for (let i = start + 8; i < html.length; i++) {
          if (html[i] === "[") depth++;
          else if (html[i] === "]") { depth--; if (depth === 0) { end = i + 1; break; } }
        }
        tiles = JSON.parse(html.slice(start + 8, end));
      }
    }
    const offers: OfferInput[] = [];
    for (const t of tiles) {
      const title = String(t.title ?? "").replace(/ /g, " ");
      const m = title.match(/^iPhone (.+?) (\d+) ?(Go|To) reconditionné(?: - (.+?))?(?: \(|$)/i);
      const raw = Number(t.price?.currentPrice?.raw_amount);
      if (!m || !raw) continue;
      const gb = Number(m[2]) * (/To/i.test(m[3]) ? 1024 : 1);
      const modelId = appleModelId(m[1]);
      offers.push({
        id: `apple-refurb-fr:${t.price?.partNumber ?? `${modelId}-${gb}-${m[4]}`}`, modelId, storageGb: gb, condition: "reconditionne",
        seller: "Apple", platform: "Apple Store – produits reconditionnés", price: raw, shipping: freeShipping ? 0 : null, mandatoryFees: 0,
        shippingStatus: freeShipping ? "gratuite_annoncee" : "inconnue", shippingNote: freeShipping ? "« Livraison gratuite » affiché sur la page Apple" : null,
        stock: "en_stock",
        color: m[4] ?? null, grade: "Reconditionné par Apple (programme officiel, sans grade esthétique publié)", batteryNote: null,
        warranty: null, returnsPolicy: null, url: `https://www.apple.com${t.productDetailsUrl ?? "/fr/shop/refurbished/iphone"}`.split("?")[0],
        source: "apple-refurb-fr",
        create: { brand: "apple", brandName: "Apple", name: `iPhone ${m[1].replace(/^Air$/i, "17 Air")}`, product: "iphone", os: "ios" },
      });
    }
    saveOffers(db, "apple-refurb-fr", offers, run.stats);
    rememberOffers("apple-refurb-fr", offers);
    run.finish();
  } catch (e) {
    run.stats.notes.push((e as Error).message);
    keepLastValidOffers(db, "apple-refurb-fr", run.stats);
    run.finish("echec");
  }
}

/** Code fabricant Samsung de la variante (« SM-S931BZDDEUB »), lu dans l'adresse de l'offre. */
export function samsungCode(url: string): string | null {
  const c = url.match(/modelCode=(SM[-0-9A-Z]+)/i)?.[1] ?? url.match(/-(sm[-0-9a-z]+?)\/?$/i)?.[1];
  if (!c) return null;
  const up = c.toUpperCase();
  return `Code ${/^SM-/.test(up) ? up : up.replace(/^SM/, "SM-").replace(/^SM-5/, "SM5")}`;
}

async function importSamsung(db: DatabaseSync) {
  const run = startRun(db, "Samsung Shop FR");
  const url = "https://www.samsung.com/fr/smartphones/all-smartphones/";
  // Livraison : conditions officielles de data/sources/shipping-policies.json (appliquées dans saveOffers) ;
  // SAMSUNG_FR_SHIPPING_EUR, s'il est renseigné, les remplace.
  const shippingEnv = process.env.SAMSUNG_FR_SHIPPING_EUR;
  const shipping = shippingEnv !== undefined && shippingEnv !== "" ? Number(shippingEnv) : null;
  try {
    const html = await get(url);
    const block = html.match(/<script type="application\/ld\+json" date-type="seo">([\s\S]*?)<\/script>/)?.[1];
    if (!block) throw new Error("JSON-LD introuvable");
    const list = JSON.parse(block).itemListElement as { item: { name: string; "@id": string; offers?: { price: string; availability: string } } }[];
    const offers: OfferInput[] = [];
    for (const { item } of list) {
      const pageUrl = item["@id"];
      let cap: [string, string, string] | null = pageUrl.match(/-(\d+)(gb|tb)[-/]/i) as [string, string, string] | null;
      let capacityNote: string | null = null;
      if (!cap && item.offers?.price) {
        // L'adresse ne donne que le code fabricant : la capacité exacte de ce code vient d'Open Icecat.
        const code = pageUrl.match(/modelCode=(SM-[A-Z0-9]+)/i)?.[1]?.toUpperCase();
        if (code) {
          const ice = await fetchIcecat({ brand: "Samsung", mpn: code }).catch(() => null);
          const gb = ice?.ok ? mapIcecat(ice.product).storageGb : null;
          if (gb) {
            cap = ["", String(gb >= 1024 ? gb / 1024 : gb), gb >= 1024 ? "tb" : "gb"];
            capacityNote = `capacité du code ${code} selon Open Icecat`;
          }
        }
      }
      if (!cap || !item.offers?.price) {
        run.stats.notes.push(`capacité non indiquée, offre non attribuée : ${item.name} (${pageUrl})`);
        continue;
      }
      if (!/InStock/i.test(item.offers.availability)) continue;
      const refurb = /Reconditionn/i.test(item.name);
      const name = item.name.replace(/\s*-\s*Reconditionné.*$/i, "").replace(/\s*\(Couleurs? exclusives?\)/i, "").trim();
      const gb = Number(cap[1]) * (cap[2].toLowerCase() === "tb" ? 1024 : 1);
      offers.push({
        id: `samsung-fr:${slugify(pageUrl.split("/").filter(Boolean).pop() ?? pageUrl)}`,
        modelId: modelSlug("Samsung", name), storageGb: gb, condition: refurb ? "reconditionne" : "neuf",
        seller: "Samsung", platform: "samsung.com/fr", price: Number(item.offers.price), shipping, mandatoryFees: 0,
        shippingStatus: shipping === null ? "inconnue" : shipping === 0 ? "gratuite_annoncee" : "payante",
        shippingNote: [shipping === null ? null : "Montant renseigné après vérification (SAMSUNG_FR_SHIPPING_EUR)", capacityNote].filter(Boolean).join(" ; ") || null,
        stock: "en_stock",
        color: null, grade: refurb ? "Reconditionné Premium par Samsung (grade esthétique non publié sur la page)" : null,
        batteryNote: null, warranty: null, returnsPolicy: null, url: pageUrl, source: "samsung-fr",
        variantLabel: samsungCode(pageUrl),
        create: { brand: "samsung", brandName: "Samsung", name, product: "samsung-mobile", os: "android" },
      });
    }
    saveOffers(db, "samsung-fr", offers, run.stats);
    rememberOffers("samsung-fr", offers);
    run.finish();
  } catch (e) {
    run.stats.notes.push((e as Error).message);
    keepLastValidOffers(db, "samsung-fr", run.stats);
    run.finish("echec");
  }
}

/** Offres vérifiées manuellement (data/sources/offers-manual.json), même format que OfferInput. */
/**
 * Relevés de prix conservés (étape 3) : chargés dans price_observations pour les prix datés. Les relevés manuels ou
 * importés (CSV) encore récents deviennent aussi des offres « releve-manuel », soumises aux mêmes règles que toutes les
 * offres (isFresh : 3 jours) ; ceux des collecteurs y sont déjà. Seules les sources approuvées sont chargées.
 */
export function importPriceObservations(db: DatabaseSync) {
  const run = startRun(db, "Relevés de prix conservés (data/sources/releves-prix.json)");
  const loaded = loadObservationsIntoDb(db, ROOT);
  run.stats.added = loaded.observations;
  run.stats.updated = loaded.offers;
  run.stats.notes.push(`${loaded.observations} relevé(s) de sources approuvées, ${loaded.offers} offre(s) récente(s) issue(s) de relevés manuels, ${loaded.skipped} ignoré(s) (source non approuvée ou variante absente)`);
  run.finish();
}

export function importManualOffers(db: DatabaseSync) {
  const f = path.join(SRC, "offers-manual.json");
  if (!fs.existsSync(f)) return;
  const run = startRun(db, "offres saisies manuellement");
  const list = JSON.parse(fs.readFileSync(f, "utf8")).offers as OfferInput[];
  if (list.length) saveOffers(db, "manuel", list.map((o) => ({ ...o, source: "manuel" })), run.stats);
  run.finish();
}


/**
 * Relevé d'une source marchande : en cas d'échec (réseau, page modifiée, zéro offre lue),
 * aucune offre n'est modifiée — ni effacée, ni redatée. L'échec est journalisé.
 */
export async function runOfferSource(db: DatabaseSync, name: string, source: string, read: () => Promise<OfferInput[]>) {
  const run = startRun(db, name);
  try {
    const offers = await read();
    // Garde-fou : une chute brutale du nombre d'offres signale presque toujours une page modifiée.
    const prev = (db.prepare("SELECT COUNT(*) n FROM offers WHERE source=? AND available=1 AND is_test=0").get(source) as { n: number }).n;
    if (prev >= 5 && offers.length < prev * 0.5 && process.env.FORCE_IMPORT !== "1")
      throw new Error(`anomalie : ${offers.length} offres lues contre ${prev} au relevé précédent — données précédentes conservées (FORCE_IMPORT=1 pour accepter)`);
    saveOffers(db, source, offers, run.stats);
    rememberOffers(source, offers);
    run.finish();
    return true;
  } catch (e) {
    run.stats.notes.push((e as Error).message);
    keepLastValidOffers(db, source, run.stats);
    run.finish("echec");
    return false;
  }
}

// ───────────────────────── Inventaire REDMI France ─────────────────────────

// ───────────────────────── OPPO : inventaire et fiches officielles ─────────────────────────
/** Code réglementaire d'un modèle (rattachement EPREL uniquement). */
function saveRegulatoryCode(db: DatabaseSync, code: string, modelId: string, source: string) {
  db.exec(`CREATE TABLE IF NOT EXISTS product_ids (
    scheme TEXT NOT NULL, value TEXT NOT NULL, model_id TEXT NOT NULL, storage_gb INTEGER, source TEXT NOT NULL, checked_at TEXT NOT NULL,
    PRIMARY KEY (scheme, value))`);
  db.prepare(`INSERT INTO product_ids (scheme, value, model_id, storage_gb, source, checked_at) VALUES ('regulatory', ?, ?, NULL, ?, ?)
    ON CONFLICT(scheme, value) DO UPDATE SET model_id=excluded.model_id, source=excluded.source, checked_at=excluded.checked_at`)
    .run(code, modelId, source, new Date().toISOString().slice(0, 10));
}

async function importOppo(db: DatabaseSync, stats: { added: number; updated: number; notes: string[] }) {
  const inv = oppoInventory();
  type Kept = { url: string; locale: string; specs: Record<string, unknown>; configs: { storage: number; ram: number | null }[]; cph: string[]; sv: number | null; svUrl: string | null };
  const cache = pageCache<Kept>("oppo", now().slice(0, 10));
  let ok = 0, kept = 0;
  const missing: string[] = [];
  const pages = new Map<string, Kept>();
  for (const e of inv.models) {
    // Page lue : résultat enregistré (imports locaux) ; page muette : dernier relevé valide, pour qu'aucune fiche
    // vérifiée ne disparaisse sur un échec temporaire du site OPPO.
    const live = await fetchOppoSpecs(e.slug);
    let page: (Kept & { releve_le?: string }) | null = null;
    if (live) {
      const overview = await fetchOppoOverview(live.url);
      const sv = overview ? parseSupervoocW(overview.text) : null;
      page = { url: live.url, locale: live.locale, ...parseOppoSpecs(live.text, e.name), cph: [...new Set(live.text.match(/\bCPH\d{4}\b/g) ?? [])], sv, svUrl: overview?.url ?? null };
      cache.keep(e.slug, page);
    } else page = cache.get(e.slug);
    if (!page) {
      missing.push(e.name);
      continue;
    }
    pages.set(e.slug, page);
    if (!live) kept++;
    const keptNote = live ? "" : ` — dernier relevé valide du ${page.releve_le}`;
    const before = db.prepare("SELECT 1 FROM models WHERE id=?").get(modelSlug("OPPO", e.name));
    const fr = page.locale === "France";
    const existing = db.prepare("SELECT fr_status FROM models WHERE id=?").get(modelSlug("OPPO", e.name)) as { fr_status: string } | undefined;
    const id = upsertModel(db, {
      brand: "oppo", brandName: "OPPO", name: e.name, series: e.series, os: "android",
      form: /flip/i.test(e.slug) ? "clapet" : /find-n/i.test(e.slug) ? "pliable" : "classique",
      release: null, releaseSource: `Date de lancement non publiée sur la page consultée : ${page.url}`,
      frStatus: fr || existing?.fr_status === "confirme" ? "confirme" : "a_verifier",
      frSource: fr ? `Page officielle OPPO France : ${page.url}` : undefined,
    }, stats);
    if (!before) stats.notes.push(`ajouté : ${e.name} (${page.locale})`);
    const { specs, configs, sv, svUrl } = page;
    const source = `OPPO — caractéristiques officielles (site ${page.locale})${keptNote}`;
    for (const [k, v] of Object.entries(specs)) upsertSpec(db, id, k, v, source, page.url, stats);
    // Charge : la page produit annonce la puissance SUPERVOOC, parfois absente de la page « Caractéristiques ».
    if (svUrl && sv && sv > Number(specs.charge_w ?? 0))
      upsertSpec(db, id, "charge_w", sv, `OPPO — page produit officielle (site ${page.locale})${keptNote}`, svUrl, stats);
    // Page produit relue sans valeur claire : une ancienne valeur qui en venait n'est plus justifiée.
    else if (svUrl) db.prepare("DELETE FROM specs WHERE model_id=? AND key='charge_w' AND kind='annonce' AND source_name LIKE 'OPPO — page produit officielle%'").run(id);
    for (const c of configs)
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ram_gb=excluded.ram_gb").run(`${id}-${c.storage}`, id, c.storage, c.ram);
    // Code réglementaire (CPHxxxx) affiché sur la page officielle : sert seulement au rattachement EPREL (schéma « regulatory »,
    // jamais utilisé pour rapprocher une offre marchande). Page européenne seulement, et un seul code pour éviter toute ambiguïté.
    const cph = page.cph;
    if (cph.length === 1 && ["France", "Belgique", "Luxembourg"].includes(page.locale))
      saveRegulatoryCode(db, cph[0], id, `OPPO — page Caractéristiques officielle (site ${page.locale})`);
    else if (cph.length > 1) stats.notes.push(`${e.name} : plusieurs codes réglementaires (${cph.join(", ")}), aucun retenu`);
    db.prepare(`INSERT INTO support (model_id, source_name, source_url, checked_at, level)
        VALUES (?, 'OPPO — aucune échéance datée publiée sur la page consultée', ?, ?, 'consulte')
      ON CONFLICT(model_id) DO NOTHING`).run(id, page.url, new Date().toISOString().slice(0, 10));
    ok++;
    if (live) await new Promise((r) => setTimeout(r, 300));
  }
  cache.save();
  // Même modèle CPH vendu sous deux noms : configurations ajoutées à la fiche retenue, sans modifier celles qu'elle a déjà.
  const cm = oppoConfigMerges(inv, pages);
  stats.notes.push(...cm.notes);
  for (const m of cm.merges) {
    const into = modelSlug("OPPO", m.intoName);
    for (const c of m.configs)
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO NOTHING").run(`${into}-${c.storage}`, into, c.storage, c.ram);
  }
  stats.notes.push(`${ok}/${inv.models.length} fiches OPPO relevées` + (kept ? ` (dont ${kept} reprise(s) du dernier relevé valide, page indisponible)` : "") + (missing.length ? ` ; page introuvable : ${missing.join(", ")}` : ""));
}

// ───────────────────────── HONOR : inventaire et fiches officielles ─────────────────────────
async function importHonor(db: DatabaseSync, stats: { added: number; updated: number; notes: string[] }) {
  const inv = honorInventory();
  const cache = await refreshHonorCache(inv.models.map((m) => m.slug), stats.notes);
  let ok = 0;
  const missing: string[] = [];
  for (const e of inv.models) {
    const page = cache[e.slug];
    if (!page) {
      missing.push(e.name);
      continue;
    }
    const before = db.prepare("SELECT 1 FROM models WHERE id=?").get(modelSlug("HONOR", e.name));
    const id = upsertModel(db, {
      brand: "honor", brandName: "HONOR", name: e.name, series: e.series, os: "android",
      form: /magic-v/i.test(e.slug) ? "pliable" : "classique",
      release: null, releaseSource: `Date de lancement non publiée sur la page consultée : ${page.url}`,
      frStatus: "confirme", frSource: `Page officielle HONOR France : ${page.url}`,
    }, stats);
    if (!before) stats.notes.push(`ajouté : ${e.name}`);
    const { specs, configs } = parseHonorSpecs(page.pairs, e.name);
    const source = `HONOR France — caractéristiques officielles (relevé du ${page.fetched_at.slice(0, 10)})`;
    for (const [k, v] of Object.entries(specs)) upsertSpec(db, id, k, v, source, page.url, stats);
    for (const c of configs)
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ram_gb=excluded.ram_gb").run(`${id}-${c.storage}`, id, c.storage, c.ram);
    db.prepare(`INSERT INTO support (model_id, source_name, source_url, checked_at, level)
        VALUES (?, 'HONOR — aucune échéance datée publiée sur la page consultée', ?, ?, 'consulte')
      ON CONFLICT(model_id) DO NOTHING`).run(id, page.url, page.fetched_at.slice(0, 10));
    ok++;
  }
  stats.notes.push(`${ok}/${inv.models.length} fiches HONOR` + (missing.length ? ` ; pas encore relevées : ${missing.join(", ")}` : ""));
}

// ───────────────────────── realme : inventaire et fiches officielles ─────────────────────────
async function importRealme(db: DatabaseSync, stats: { added: number; updated: number; notes: string[] }) {
  const inv = realmeInventory();
  type Kept = { url: string; specs: Record<string, unknown>; configs: { storage: number; ram: number | null }[] };
  const cache = pageCache<Kept>("realme", now().slice(0, 10));
  let ok = 0, kept = 0;
  const missing: string[] = [];
  for (const e of inv.models) {
    // Même protection qu'OPPO : dernier relevé valide si la page realme ne répond pas.
    const live = await fetchRealmeSpecs(e.slug);
    let page: (Kept & { releve_le?: string }) | null = null;
    if (live) {
      page = { url: live.url, ...parseRealmeSpecs(live.text, e.name) };
      cache.keep(e.slug, page);
    } else page = cache.get(e.slug);
    if (!page) {
      missing.push(e.name);
      continue;
    }
    if (!live) kept++;
    const before = db.prepare("SELECT 1 FROM models WHERE id=?").get(modelSlug("realme", e.name));
    const id = upsertModel(db, {
      brand: "realme", brandName: "realme", name: e.name, series: e.series, os: "android", form: "classique",
      release: null, releaseSource: `Date de lancement non publiée sur la page consultée : ${page.url}`,
      frStatus: "confirme", frSource: `Boutique officielle realme France : ${page.url}`,
    }, stats);
    if (!before) stats.notes.push(`ajouté : ${e.name}`);
    const { specs, configs } = page;
    const source = `realme France — caractéristiques officielles${live ? "" : ` — dernier relevé valide du ${page.releve_le}`}`;
    for (const [k, v] of Object.entries(specs)) upsertSpec(db, id, k, v, source, page.url, stats);
    for (const c of configs)
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ram_gb=COALESCE(excluded.ram_gb, configs.ram_gb)").run(`${id}-${c.storage}`, id, c.storage, c.ram);
    db.prepare(`INSERT INTO support (model_id, source_name, source_url, checked_at, level)
        VALUES (?, 'realme — aucune échéance datée publiée sur la page consultée', ?, ?, 'consulte')
      ON CONFLICT(model_id) DO NOTHING`).run(id, page.url, new Date().toISOString().slice(0, 10));
    ok++;
    if (live) await new Promise((r) => setTimeout(r, 400));
  }
  cache.save();
  stats.notes.push(`${ok}/${inv.models.length} fiches realme` + (kept ? ` (dont ${kept} reprise(s) du dernier relevé valide, page indisponible)` : "") + (missing.length ? ` ; page introuvable : ${missing.join(", ")}` : ""));
}

// ───────────────────────── ASUS : fiches officielles ─────────────────────────
async function importAsus(db: DatabaseSync, stats: { added: number; updated: number; notes: string[] }) {
  type Kept = { specs: Record<string, unknown>; configs: { storage: number; ram: number | null }[] };
  const cache = pageCache<Kept>("asus", now().slice(0, 10));
  let ok = 0, kept = 0;
  const missing: string[] = [];
  for (const m of ASUS_MODELS) {
    // Même protection qu'OPPO et realme : dernier relevé valide si la page ASUS ne répond pas.
    const text = await fetchAsusSpecs(m.url);
    let page: (Kept & { releve_le?: string }) | null = null;
    if (text) {
      page = parseAsusSpecs(text, m.name);
      cache.keep(m.url, page);
    } else page = cache.get(m.url);
    if (!page) {
      missing.push(m.name);
      continue;
    }
    if (!text) kept++;
    const before = db.prepare("SELECT 1 FROM models WHERE id=?").get(modelSlug("ASUS", m.name));
    const id = upsertModel(db, {
      brand: "asus", brandName: "ASUS", name: m.name, series: m.series, os: "android", form: "classique",
      release: null, releaseSource: `Date de lancement non publiée sur la page consultée : ${m.url}`,
      frStatus: "confirme", frSource: `Page officielle ASUS France : ${m.url}`,
    }, stats);
    if (!before) stats.notes.push(`ajouté : ${m.name}`);
    const { specs, configs } = page;
    const source = `ASUS France — caractéristiques officielles${text ? "" : ` — dernier relevé valide du ${page.releve_le}`}`;
    for (const [k, v] of Object.entries(specs)) upsertSpec(db, id, k, v, source, m.url, stats);
    for (const c of configs)
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO NOTHING").run(`${id}-${c.storage}`, id, c.storage, c.ram);
    ok++;
    if (text) await new Promise((r) => setTimeout(r, 500));
  }
  cache.save();
  stats.notes.push(`${ok}/${ASUS_MODELS.length} fiches ASUS` + (kept ? ` (dont ${kept} reprise(s) du dernier relevé valide, page indisponible)` : "") + (missing.length ? ` ; page introuvable : ${missing.join(", ")}` : ""));
}

// ───────────────────────── Xiaomi Store France ─────────────────────────
/**
 * Xiaomi Store France : import automatique ARRÊTÉ le 03-12-2026 (mi.com refuse les robots identifiés ; voir
 * scripts/xiaomi-archive.ts). Seul le lecteur de variantes ci-dessous est conservé (testé), pour des données
 * obtenues par une voie autorisée : il ne fait aucune requête.
 */
interface XiaomiItem {
  item_id: number;
  item_name: string;
  price: number;
  is_sale: boolean;
  is_out_of_stock: boolean;
  is_not_for_sale: boolean;
}

export function xiaomiVariantOffers(
  items: XiaomiItem[],
  ctx: { tag: string; modelId: string; create: OfferInput["create"] },
): OfferInput[] {
  // Regroupe les coloris d'une même capacité : on garde le prix le plus bas parmi les coloris en stock.
  // Plusieurs RAM pour un même stockage (8 Go + 512 Go, 12 Go + 512 Go) : la variante retenue et sa RAM sont enregistrées
  // avec l'offre, pour ne jamais afficher le prix d'une variante 8 Go sous la mention 12 Go.
  const byStorage = new Map<number, { item: XiaomiItem; inStock: boolean }>();
  for (const it of items) {
    if (!it.is_sale || it.is_not_for_sale || !it.price) continue;
    const m = it.item_name.match(/(\d+)\s*GO\s*\+\s*(\d+)\s*(GO|TO)/i);
    if (!m) continue;
    const gb = Number(m[2]) * (/TO/i.test(m[3]) ? 1024 : 1);
    const inStock = !it.is_out_of_stock;
    const prev = byStorage.get(gb);
    const better = !prev || (inStock && !prev.inStock) || (inStock === prev.inStock && it.price < prev.item.price);
    if (better) byStorage.set(gb, { item: it, inStock });
  }
  return [...byStorage.entries()].map(([gb, { item, inStock }]) => ({
    id: `xiaomi-fr:${ctx.tag}:${gb}`, modelId: ctx.modelId, storageGb: gb, capacityStatus: "confirmee", condition: "neuf",
    seller: "Xiaomi", platform: "mi.com/fr", price: item.price, shipping: null, shippingStatus: "inconnue",
    shippingNote: "Frais de livraison non indiqués sur la page produit", mandatoryFees: 0, stock: inStock ? "en_stock" : "rupture",
    color: item.item_name.replace(/\s*\d+\s*GO\s*\+.*$/i, "").split(/\s+/).pop() ?? null,
    ...xiaomiVariant(item.item_name), grade: null, batteryNote: null, warranty: null, returnsPolicy: null,
    url: `https://www.mi.com/fr/product/${ctx.tag}/buy/?gid=${item.item_id}`, source: "xiaomi-fr", create: ctx.create,
  }));
}

/** « POCO X8 Pro Vert 8 GO + 512 GO » → variante « Vert 8 Go + 512 Go », RAM 8. */
export function xiaomiVariant(name: string): { variantLabel: string | null; ramGb: number | null } {
  // « Blanc8 GO + 256 GO » (sans espace) existe aussi chez Xiaomi : le coloris s'arrête au premier chiffre.
  const m = name.match(/(\p{L}+)\s*(\d+)\s*GO\s*\+\s*(\d+)\s*(GO|TO)\s*$/iu);
  if (!m) return { variantLabel: null, ramGb: null };
  return { variantLabel: `${m[1]} ${m[2]} Go + ${m[3]} ${m[4].toUpperCase() === "TO" ? "To" : "Go"}`, ramGb: Number(m[2]) };
}


// ───────────────────────── Google Store France ─────────────────────────
/**
 * Source : pages produit publiques du Google Store France (store.google.com/fr/product/<pixel>).
 * La page affiche « À partir de X € » sans capacité : prix de départ, jamais attribué à une capacité,
 * donc toujours « à vérifier ». La livraison standard gratuite est annoncée explicitement sur la page.
 */
export function parseGoogleStorePage(html: string, modelName: string): { price: number; freeShipping: boolean } | null {
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";
  // La page doit bien être celle du modèle (pas une redirection vers un autre Pixel).
  const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim();
  if (!norm(title).includes(norm(modelName))) return null;
  // Deux balisages connus : data-test="price" (jusqu'en 2026) et le bloc pricing_price_base (constaté le 19-12-2026).
  const m = html.match(/data-test="price">\s*À partir de ([\d\s  ]+(?:,\d{2})?)\s*€/)
    ?? html.match(/pricing_price_base[^>]*>(?:\s*<[^>]+>){0,8}\s*À partir de ([\d\s  ]+(?:,\d{2})?)\s*€/);
  if (!m) return null;
  const price = Number(m[1].replace(/[\s  ]/g, "").replace(",", "."));
  if (!price) return null;
  return { price, freeShipping: /Livraison standard gratuite|Livraison et retours sans frais/i.test(html) };
}

async function importGoogleStore(db: DatabaseSync) {
  return runOfferSource(db, "Google Store FR", "google-store-fr", async () => {
    const pixels = db.prepare("SELECT id, name FROM models WHERE brand_id='google' AND is_test=0").all() as { id: string; name: string }[];
    const offers: OfferInput[] = [];
    for (const p of pixels) {
      const slug = p.name.toLowerCase().replace(/\s+/g, "_");
      const url = `https://store.google.com/fr/product/${slug}?hl=fr`;
      let html: string;
      try {
        html = await get(url);
      } catch {
        continue; // modèle plus vendu sur le Google Store
      }
      const parsed = parseGoogleStorePage(html, p.name);
      await new Promise((r) => setTimeout(r, 300));
      if (!parsed) continue;
      offers.push({
        id: `google-store-fr:${slug}`, modelId: p.id, storageGb: 0, capacityStatus: "prix_de_depart", condition: "neuf",
        seller: "Google", platform: "store.google.com/fr", price: parsed.price,
        shipping: parsed.freeShipping ? 0 : null, shippingStatus: parsed.freeShipping ? "gratuite_annoncee" : "inconnue",
        shippingNote: parsed.freeShipping ? "« Livraison standard gratuite » affiché sur le Google Store ; prix « à partir de », capacité à choisir" : "Frais de livraison non indiqués",
        mandatoryFees: 0, stock: "inconnu", color: null, grade: null, batteryNote: null, warranty: null, returnsPolicy: null,
        url, source: "google-store-fr",
      });
    }
    return offers;
  });
}

// ───────────────────────── Contrôle des variantes ─────────────────────────
/** Sources vérifiées par API (identifiant fabricant contrôlé à l'import) : aucune page lue par robot. */
const API_VERIFIED = new Set(["ebay-fr"]);

/**
 * Ouvre la page de destination de chaque offre active et vérifie qu'elle mentionne la capacité
 * et le prix importés. Écart → offre marquée « ecart » (exclue des résultats « dans le budget »).
 */
async function verifyOffers(db: DatabaseSync) {
  const run = startRun(db, "Contrôle des pages vendeurs");
  // Sources dont la page produit charge le prix par script : contrôle automatique impossible sans navigateur.
  const JS_RENDERED = new Set(["xiaomi-fr"]);
  const rows = db.prepare(`SELECT o.id, o.url, o.price, o.capacity_status, o.source, c.storage_gb FROM offers o JOIN configs c ON c.id=o.config_id
    WHERE o.available=1 AND o.is_test=0`).all() as { id: string; url: string; price: number; capacity_status: string; source: string; storage_gb: number }[];
  for (const r of rows.filter((x) => JS_RENDERED.has(x.source)))
    db.prepare("UPDATE offers SET variant_check='non_controlable', variant_checked_at=? WHERE id=?").run(now(), r.id);
  for (const r of rows.filter((x) => API_VERIFIED.has(x.source)))
    db.prepare("UPDATE offers SET variant_check='ok', variant_checked_at=? WHERE id=?").run(now(), r.id);
  rows.splice(0, rows.length, ...rows.filter((x) => !JS_RENDERED.has(x.source) && !API_VERIFIED.has(x.source)));
  const cache = new Map<string, string | null>();
  for (const r of rows) {
    if (!cache.has(r.url)) {
      try { cache.set(r.url, (await get(r.url)).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")); } catch { cache.set(r.url, null); }
    }
    const text = cache.get(r.url);
    if (text === null || text === undefined) { run.stats.notes.push(`page inaccessible : ${r.url}`); continue; }
    const priceStr = Number.isInteger(r.price) ? String(r.price) : r.price.toFixed(2).replace(".", ",");
    const priceOk = text.replace(/\s/g, "").replace(/(\d)(?:€|&euro;)(\d{2})(?!\d)/g, "$1,$2").includes(priceStr.replace(/\s/g, "")) || text.includes(String(r.price));
    const cap = r.storage_gb >= 1024 ? [`${r.storage_gb / 1024} To`, `${r.storage_gb / 1024}TB`, `${r.storage_gb / 1024} TB`] : [`${r.storage_gb} Go`, `${r.storage_gb}GB`, `${r.storage_gb} GB`, `${r.storage_gb}go`, `${r.storage_gb}gb`];
    const capOk = r.capacity_status === "prix_de_depart" || cap.some((c) => text.toLowerCase().includes(c.toLowerCase())) || r.url.toLowerCase().includes(`${r.storage_gb}gb`);
    // Page dont les prix sont chargés par script (aucun prix « € » dans le HTML) : contrôle impossible sans navigateur.
    const hasPrices = /\d[\d\s.,]*\s?(€|&euro;|EUR)/.test(text) || /"price"\s*:/.test(text);
    const status = !hasPrices ? "non_controlable" : priceOk && capOk ? "ok" : "ecart";
    if (status === "ecart") run.stats.notes.push(`écart ${r.id} : ${priceOk ? "" : "prix absent de la page "}${capOk ? "" : "capacité absente de la page"}`);
    db.prepare("UPDATE offers SET variant_check=?, variant_checked_at=? WHERE id=?").run(status, now(), r.id);
    run.stats.updated++;
  }
  run.finish();
}

// ───────────────────────── Main ─────────────────────────
/** Supprime toute donnée des marques exclues (règle unique : data/sources/brand-policy.json). */
export function purgeExcludedBrands(db: DatabaseSync): number {
  const ids = (db.prepare("SELECT id FROM brands").all() as { id: string }[]).map((b) => b.id).filter(isExcludedBrand);
  let removed = 0;
  for (const b of ids) {
    const models = `(SELECT id FROM models WHERE brand_id='${b}')`;
    db.exec(`DELETE FROM offers WHERE config_id IN (SELECT id FROM configs WHERE model_id IN ${models});
      DELETE FROM market_observations WHERE config_id IN (SELECT id FROM configs WHERE model_id IN ${models});
      DELETE FROM configs WHERE model_id IN ${models};
      DELETE FROM specs WHERE model_id IN ${models};
      DELETE FROM support WHERE model_id IN ${models};
      DELETE FROM media WHERE model_id IN ${models};`);
    try { db.exec(`DELETE FROM product_ids WHERE model_id IN ${models}`); } catch { /* table absente */ }
    removed += Number(db.prepare("DELETE FROM models WHERE brand_id=?").run(b).changes);
    db.prepare("DELETE FROM series WHERE brand_id=?").run(b);
    db.prepare("DELETE FROM brands WHERE id=?").run(b);
  }
  return removed;
}

/**
 * Alerte : toute étape en échec pendant cette exécution est consignée dans data/alerts.log et, si
 * ALERT_WEBHOOK_URL est défini dans .env.local (Slack, Discord, Teams…), envoyée à ce webhook.
 */
export async function reportProblems(db: DatabaseSync, since: string) {
  const failed = db.prepare("SELECT source, notes FROM import_runs WHERE started_at >= ? AND status <> 'ok' ORDER BY id").all(since) as { source: string; notes: string | null }[];
  if (!failed.length) return [];
  const lines = failed.map((f) => `• ${f.source} : ${(f.notes ?? "échec").split("\n").slice(-1)[0]}`);
  const text = `PickJust — ${failed.length} étape(s) d'import en échec le ${new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}\n${lines.join("\n")}`;
  // Pendant les tests, rien n'est écrit dans le vrai journal ni envoyé au webhook.
  if (process.env.VITEST) return failed;
  fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
  fs.appendFileSync(path.join(ROOT, "data", "alerts.log"), `${new Date().toISOString()} ${text}\n\n`);
  console.warn(text);
  const hook = process.env.ALERT_WEBHOOK_URL;
  if (hook) {
    try {
      await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(15_000) });
    } catch (e) {
      console.warn(`webhook d'alerte injoignable : ${(e as Error).message}`);
    }
  }
  return failed;
}

async function main() {
  const startedAt = new Date().toISOString();
  const db = openDb();
  const purged = purgeExcludedBrands(db);
  if (purged) console.log(`[Marques exclues] ${purged} modèles supprimés (brand-policy.json)`);
  if (want("brands")) importBrands(db);
  if (want("eol")) await importEol(db);
  if (want("editorial")) importEditorial(db);
  if (want("editorial")) importFrInventory(db);
  if (want("editorial")) importVerifiedAdditions(db);
  if (want("specs")) importSpecs(db);
  // Xiaomi, REDMI, POCO : relevés archivés (mi.com refuse les robots), avant les offres pour que les autres sources s'y rattachent.
  if (want("offers") || want("official")) {
    const run = startRun(db, "Xiaomi — archive des relevés mi.com");
    importXiaomiArchive(db, run.stats);
    run.finish();
  }
  // Offres d'abord : les fiches officielles Samsung et Open Icecat partent des pages et codes des offres.
  if (want("offers")) {
    await importAppleStore(db);
    await importAppleRefurb(db);
    await importSamsung(db);
    await importGoogleStore(db);
    // Flux d'affiliation : actifs seulement si MERCHANT_FEEDS est renseigné dans .env.local.
    const feeds = configuredFeeds();
    if (!feeds.length) console.log("[Flux marchands] aucun flux configuré (MERCHANT_FEEDS) — étape ignorée");
    // Correspondances validées manuellement (data/sources/correspondances-flux.json) : identifiants en plus d'Icecat.
    const matchNotes = { notes: [] as string[] };
    const validated = importValidatedMatches(db, matchNotes);
    if (validated || matchNotes.notes.length) console.log(`[Flux marchands] ${validated} correspondances validées chargées ${matchNotes.notes.join(" ; ")}`);
    const rules = loadAdvertiserRules();
    for (const f of feeds) {
      await runOfferSource(db, `Flux ${f.name}`, `flux-${f.name}`, async () => {
        const rows = parseFeed(await downloadFeed(f.url));
        const notes = { notes: [] as string[], setAside: [] as SetAside[] };
        const offers = feedToOffers(db, `flux-${f.name}`, rows, notes, rules[f.name]);
        // Propositions de rapprochement : conservées seulement hors Vercel (disque effacé à chaque build).
        if (process.env.VERCEL !== "1") {
          const p = recordProposals(db, f.name, notes.setAside);
          console.log(`[Flux ${f.name}] propositions de rapprochement : ${p.added} nouvelles, ${p.updated} mises à jour, ${p.total} au total (à examiner dans /admin/rapprochements)`);
        }
        const imgs = saveFeedImages(db, `flux-${f.name}`, offers.images);
        const review = path.join(ROOT, "data", "flux-a-verifier", `${f.name}.csv`);
        fs.mkdirSync(path.dirname(review), { recursive: true });
        fs.writeFileSync(review, setAsideCsv(notes.setAside));
        console.log(`[Flux ${f.name}] ${notes.notes.join(" ")} ; ${imgs} images marchandes ; lignes mises de côté : ${path.relative(ROOT, review)}`);
        return offers;
      });
    }
    importManualOffers(db);
    importPriceObservations(db);
  }
  if (want("offers") || want("verify")) await verifyOffers(db);
  // Cote d'occasion : API officielle eBay, active seulement si EBAY_CLIENT_ID / EBAY_CLIENT_SECRET sont configurés.
  if (want("offers") || want("occasion")) {
    if (!ebayConfigured()) console.log("[Occasion eBay] import désactivé ou clés absentes (EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_IMPORT_ACTIVE=1) — étape ignorée");
    else {
      const run = startRun(db, "Occasion eBay");
      try {
        // Modèles confirmés en France, plus ceux que la règle « correctifs en cours » peut publier (anciens iPhone).
        const ongoing = JSON.stringify([...readPatchProofs().keys()]);
        const configs = (db.prepare(`SELECT c.id configId, m.name modelName, c.storage_gb storageGb FROM configs c JOIN models m ON m.id=c.model_id
          WHERE c.storage_gb > 0 AND m.is_test=0 AND (m.fr_status='confirme' OR m.id IN (SELECT value FROM json_each(?)))`).all(ongoing) as { configId: string; modelName: string; storageGb: number }[]);
        await importEbayUsed(db, run.stats, configs);
        run.finish();
      } catch (e) {
        run.stats.notes.push((e as Error).message);
        run.finish("echec");
      }
    }
  }
  if (want("official")) {
    for (const [name, fn] of [
      ["Google — suivi officiel Pixel", importGoogleSupport],
      ["Apple — caractéristiques officielles", importAppleSpecs],
      ["Google Store — caractéristiques officielles", importGoogleSpecs],
      ["Apple — absence d'échéance vérifiée", verifyAppleNoDeadline],
      ["Samsung France — fiches officielles", importSamsungSpecs],
      ["Xiaomi Security Center — échéances de sécurité", importXiaomiSecurity],
      ["OPPO — inventaire et fiches officielles", importOppo],
      ["HONOR — inventaire et fiches officielles", importHonor],
      ["realme — inventaire et fiches officielles", importRealme],
      ["ASUS — fiches officielles", importAsus],
      // Après les inventaires : les fiches OPPO, HONOR et realme créées ci-dessus reçoivent aussi leur date (release-dates.json).
      ["Communiqués officiels — dates de commercialisation", importOfficialReleaseDates],
      // Après les inventaires : les fiches OPPO créées ci-dessus reçoivent aussi leur échéance.
      ["OPPO et OnePlus — échéances de sécurité (PSTI)", importPstiSecurity],
      ["Open Icecat", importIcecat],
      ["Étiquette énergie UE (EPREL)", importEprel],
    ] as const) {
      const run = startRun(db, name);
      try {
        await fn(db, run.stats);
        run.finish();
      } catch (e) {
        run.stats.notes.push((e as Error).message);
        run.finish("echec");
      }
    }
    // Relevés manuels sur pages officielles (modèles sans page produit en ligne) : champs vides seulement.
    {
      const run = startRun(db, "Relevés sur pages officielles (champs vides)");
      const r = importReleves(db);
      run.stats.updated = r.filled + r.replaced;
      run.stats.notes.push(`${r.filled} champs complétés, ${r.replaced} saisies éditoriales remplacées, ${r.configs} capacité(s) ajoutée(s)`);
      if (r.unknown.length) run.stats.notes.push(`fiches inconnues : ${r.unknown.join(", ")}`);
      run.finish();
      console.log(`[Relevés officiels] ${run.stats.notes.join(" ; ")}`);
    }
    // Relevés consolidés de l'audit du 04-12-2026 (ajouts vérifiés seulement) : même règle, champs vides uniquement.
    {
      const run = startRun(db, "Relevés consolidés du 04-12-2026 (champs vides)");
      const r = importReleves(db, path.join(process.cwd(), "data", "sources", "releves-consolides-2026-12-04.json"));
      run.stats.updated = r.filled + r.replaced;
      run.stats.notes.push(`${r.filled} champs complétés, ${r.replaced} saisies éditoriales remplacées, ${r.configs} capacité(s) ajoutée(s)`);
      if (r.unknown.length) run.stats.notes.push(`fiches inconnues : ${r.unknown.join(", ")}`);
      run.finish();
      console.log(`[Relevés consolidés] ${run.stats.notes.join(" ; ")}`);
    }
    recomputeChipIndexes(db);
  }
  // Adaptateurs de sources d'offres (scripts/offer-adapters.ts) : eBay aujourd'hui, réseaux d'affiliation ensuite.
  // Après les sources officielles : sur une base neuve (build Vercel), les EAN et références Open Icecat et les codes
  // réglementaires n'existent qu'à ce stade ; avant, presque aucune configuration n'était rattachable.
  if (want("offers") || want("ebay")) {
    for (const a of OFFER_ADAPTERS) {
      if (!a.configured()) { console.log(`[${a.label}] import désactivé ou clés absentes (${a.missing}) — étape ignorée`); continue; }
      await runOfferSource(db, a.label, a.source, async () => {
        const notes: string[] = [];
        const offers = await a.read(db, notes);
        console.log(`[${a.label}] ${notes.join(" ; ")}`);
        return offers;
      });
      if (API_VERIFIED.has(a.source)) db.prepare("UPDATE offers SET variant_check='ok', variant_checked_at=? WHERE source=? AND available=1").run(now(), a.source);
    }
  }
  // Tableau 2023–2026 (document fourni) : complète seulement les champs encore vides, après toutes les sources officielles.
  {
    const run = startRun(db, "Tableau 2023–2026 (champs vides)");
    const r = importTableau(db);
    run.stats.updated = r.filled.length;
    run.stats.notes.push(`${r.matched} fiches reconnues, ${r.filled.length} champs complétés, ${r.conflicts.length} écarts signalés (non appliqués)`);
    if (r.unmatched.length) run.stats.notes.push(`sans fiche : ${r.unmatched.join(", ")}`);
    const dir = path.join(process.cwd(), "audit");
    if (fs.existsSync(dir)) {
      const cell = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
      fs.writeFileSync(path.join(dir, "tableau-ecarts.csv"), ["fiche;modele;champ;valeur_site;source_site;valeur_tableau",
        ...r.conflicts.map((c) => [c.id, c.name, c.key, c.ours, c.source, c.tableau].map(cell).join(";"))].join("\n") + "\n");
      fs.writeFileSync(path.join(dir, "tableau-complements.csv"), ["fiche;champ;valeur", ...(db.prepare("SELECT model_id, key, value FROM specs WHERE source_name=? ORDER BY model_id, key").all(TABLEAU_SOURCE) as { model_id: string; key: string; value: string }[])
        .map((f) => [f.model_id, f.key, f.value].map(cell).join(";"))].join("\n") + "\n");
    }
    run.finish();
    console.log(`[Tableau 2023–2026] ${run.stats.notes.join(" ; ")}`);
  }
  // Corrections vérifiées sur pages officielles : après toutes les sources, en comparaison stricte (data/sources/corrections-verifiees.json).
  {
    const run = startRun(db, "Corrections vérifiées (comparaison stricte)");
    const r = applyCorrections(db, readCorrections());
    run.stats.updated = r.applied.length + r.emptied.length;
    run.stats.notes.push(`${r.applied.length} appliquée(s), ${r.emptied.length} champ(s) inconnu(s) vérifié(s) vidé(s) d'une source non officielle` + (r.emptied.length ? ` (${r.emptied.join(" ; ")})` : "") + (r.skipped.length ? ` ; ignorée(s) : ${r.skipped.join(" ; ")}` : ""));
    run.finish();
    console.log(`[Corrections vérifiées] ${run.stats.notes.join(" ; ")}`);
    // Une puce ajoutée ou corrigée ici doit recevoir ses indices, calculés plus haut avant les corrections.
    if (r.applied.length) recomputeChipIndexes(db);
  }
  // Puce graphique déduite du processeur (data/sources/puces-gpu.json) : une ligne par libellé de puce, avec sa source.
  {
    const file = path.join(SRC, "puces-gpu.json");
    if (fs.existsSync(file)) {
      const run = startRun(db, "Puce graphique (data/sources/puces-gpu.json)");
      const map = new Map((JSON.parse(fs.readFileSync(file, "utf8")).puces as { libelle: string; gpu: string | null; source_url: string }[])
        .filter((p) => p.gpu && p.source_url).map((p) => [p.libelle, p]));
      const chips = db.prepare("SELECT model_id, value FROM specs WHERE key='chip' AND kind='annonce'").all() as { model_id: string; value: string }[];
      const set = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?, 'gpu', ?, 'annonce', ?, ?, ?, 'editorial')
        ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url, checked_at=excluded.checked_at, level=excluded.level`);
      for (const c of chips) {
        const p = map.get(JSON.parse(c.value));
        if (!p) continue;
        set.run(c.model_id, JSON.stringify(p.gpu), "Puce graphique du processeur (fabricant de la puce ou base technique)", p.source_url, "2026-12-14");
        run.stats.updated++;
      }
      run.finish();
      console.log(`[Puce graphique] ${run.stats.updated} fiche(s)`);
    }
  }
  // Gravure et cœurs du processeur (data/sources/puces-cpu.json), par libellé de puce, avec leur source.
  {
    const file = path.join(SRC, "puces-cpu.json");
    if (fs.existsSync(file)) {
      const run = startRun(db, "Gravure et cœurs du processeur (data/sources/puces-cpu.json)");
      const map = new Map((JSON.parse(fs.readFileSync(file, "utf8")).puces as { libelle: string; gravure: string | null; cpu_ghz: number | null; cpu_coeurs: string | null; source_url: string | null }[])
        .filter((p) => p.source_url).map((p) => [p.libelle, p]));
      const set = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?, ?, ?, 'annonce', ?, ?, ?, 'editorial')
        ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url, checked_at=excluded.checked_at, level=excluded.level`);
      for (const c of db.prepare("SELECT model_id, value FROM specs WHERE key='chip' AND kind='annonce'").all() as { model_id: string; value: string }[]) {
        const p = map.get(JSON.parse(c.value));
        if (!p) continue;
        const cpu = p.cpu_coeurs ?? (p.cpu_ghz ? `jusqu'à ${String(p.cpu_ghz).replace(".", ",")} GHz` : null);
        if (p.gravure) set.run(c.model_id, "chip_node", JSON.stringify(p.gravure), "Fiche du processeur (fabricant de la puce ou base technique)", p.source_url, "2026-12-14");
        if (cpu) set.run(c.model_id, "cpu", JSON.stringify(cpu), "Fiche du processeur (fabricant de la puce ou base technique)", p.source_url, "2026-12-14");
        if (p.gravure || cpu) run.stats.updated++;
      }
      run.finish();
      console.log(`[Processeur] ${run.stats.updated} fiche(s)`);
    }
  }
  // Densité de pixels : calculée à partir de la résolution et de la diagonale déjà sourcées (aucune donnée inventée).
  {
    const run = startRun(db, "Densité de pixels (calcul)");
    const rows = db.prepare("SELECT r.model_id, r.value AS res, s.value AS inch FROM specs r JOIN specs s ON s.model_id = r.model_id AND s.key = 'screen_in' AND s.kind = 'annonce' WHERE r.key = 'resolution' AND r.kind = 'annonce'").all() as { model_id: string; res: string; inch: string }[];
    const set = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?, 'ppi', ?, 'annonce', 'Calcul PickJust : résolution et diagonale de la fiche', NULL, ?, 'editorial')
      ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, checked_at=excluded.checked_at`);
    for (const r of rows) {
      const m = /^(\d{3,4})\s*[×x]\s*(\d{3,4})$/.exec(String(JSON.parse(r.res) ?? ""));
      const inch = Number(JSON.parse(r.inch));
      if (!m || !(inch > 3)) continue;
      set.run(r.model_id, JSON.stringify(Math.round(Math.hypot(Number(m[1]), Number(m[2])) / inch)), "2026-12-14");
      run.stats.updated++;
    }
    run.finish();
    console.log(`[Densité de pixels] ${run.stats.updated} fiche(s)`);
  }
  // Capacités vérifiées (data/sources/capacites-verifiees.json) : seulement pour un modèle qui n'a encore aucune capacité.
  // Ni mémoire vive, ni prix, ni EAN : seule la capacité est créée (identifiant « modèle-Go », même convention que les offres).
  {
    const run = startRun(db, "Capacités vérifiées (data/sources/capacites-verifiees.json)");
    const list = (readJson("capacites-verifiees.json").capacites ?? []) as { model_id: string; stockage_go: number[]; source_url: string; relu_le: string }[];
    for (const c of list) {
      if (!db.prepare("SELECT 1 FROM models WHERE id=?").get(c.model_id)) { run.stats.notes.push(`modèle inconnu ${c.model_id}`); continue; }
      if (db.prepare("SELECT 1 FROM configs WHERE model_id=? AND storage_gb>0").get(c.model_id)) { run.stats.notes.push(`${c.model_id} a déjà des capacités : ignoré`); continue; }
      for (const gb of c.stockage_go) db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,NULL) ON CONFLICT(id) DO NOTHING").run(`${c.model_id}-${gb}`, c.model_id, gb);
      run.stats.added += c.stockage_go.length;
    }
    run.finish();
    console.log(`[Capacités vérifiées] ${run.stats.added} capacité(s) ajoutée(s)${run.stats.notes.length ? " ; " + run.stats.notes.join(" ; ") : ""}`);
  }
  // Configurations vérifiées (data/sources/configurations-verifiees.json) : mémoire vive par capacité, sans produit cartésien.
  {
    const run = startRun(db, "Configurations vérifiées (data/sources/configurations-verifiees.json)");
    const r = applyVerifiedConfigs(db, readVerifiedConfigs());
    run.stats.updated = r.applied.length;
    run.stats.notes.push(`${r.applied.length} modèle(s) rattaché(s)` + (r.skipped.length ? ` ; ignoré(s) : ${r.skipped.join(" ; ")}` : ""));
    run.finish();
    console.log(`[Configurations vérifiées] ${run.stats.notes.join(" ; ")}`);
  }
  // Compléments de support logiciel (data/sources/support-complements.json) : champs vides seulement, provenance conservée.
  {
    const run = startRun(db, "Compléments de support (data/sources/support-complements.json)");
    const r = applySupportComplements(db, readSupportComplements());
    run.stats.updated = r.applied.length;
    run.stats.notes.push(`${r.applied.length} appliqué(s), ${r.already.length} déjà appliqué(s), ${r.filled.length} champ(s) déjà renseigné(s), ${r.absent.length} pour un modèle absent, ${r.pending.length} en attente`);
    run.finish();
    console.log(`[Compléments de support] ${run.stats.notes.join(" ; ")}`);
  }
  if (want("media")) await importMedia(db);
  // Photos libres validées (liste versionnée) : importées à chaque build, y compris sans l'étape « media ».
  {
    const run = startRun(db, "Photos libres validées (data/sources/photos-libres.json)");
    importFreePhotos(db, run.stats);
    run.finish();
  }
  // Règle « 5G proposé en France » : recalculée à chaque import (preuves relevées + data/sources/catalog-proofs.json).
  {
    importPressReviews(db);
    const run = startRun(db, "Audit du catalogue (5G + France)");
    // Noms officiels corrigés (identifiant et adresse inchangés) : appliqués après tous les imports, donc conservés à chaque reconstruction.
    const proofFile = path.join(process.cwd(), "data", "sources", "catalog-proofs.json");
    const fixes = fs.existsSync(proofFile) ? (JSON.parse(fs.readFileSync(proofFile, "utf8")).models ?? {}) as Record<string, { officialName?: string }> : {};
    for (const [id, p] of Object.entries(fixes)) if (p.officialName) db.prepare("UPDATE models SET name=? WHERE id=?").run(p.officialName, id);
    // Échéances officielles déjà établies : reprises seulement si le relevé du jour n'en donne aucune (source indisponible).
    const restored = restoreAcquiredSupport(db);
    if (restored.length) run.stats.notes.push(`${restored.length} échéance(s) officielle(s) reprise(s) du dernier relevé valide (source indisponible)`);
    auditCatalog(db, run.stats);
    const acquired = mergeAcquiredProofs(db, now().slice(0, 10));
    if (acquired) run.stats.notes.push(`${acquired} preuve(s) enregistrée(s) comme dernière preuve valide`);
    const supKept = mergeAcquiredSupport(db, now().slice(0, 10));
    if (supKept) run.stats.notes.push(`${supKept} échéance(s) officielle(s) enregistrée(s) comme dernier relevé valide`);
    run.stats.notes.push(`statut éditorial recalculé pour ${writePublicationStatus(db)} fiches`);
    // Règle préparée (non appliquée sauf réglage publicationRule) : 5G + France sans borne de date + 24 mois de correctifs.
    const elig = evaluateEligibility(db);
    run.stats.notes.push(`règle préparée (5G + France + 24 mois) : ${Object.entries(elig).map(([k, v]) => `${v} ${k}`).join(", ")}`);
    run.finish();
    console.log(`[Audit du catalogue] ${run.stats.notes.join(" ; ")}`);
  }
  // Garde-fou : valeurs d'écran, de puce ou de caméras suspectes, toutes marques. Signalées seulement (rien n'est modifié ni bloqué).
  {
    const suspects = suspectSpecs(db);
    if (suspects.length) console.log(`[Valeurs suspectes] ${suspects.length} à vérifier : ${suspects.map((s) => `${s.model_id} ${s.key}=${s.value}`).join(" ; ")}`);
    else console.log("[Valeurs suspectes] aucune");
  }
  // Photos Open Icecat converties en WebP et servies par le site (public/photos/) : fichiers déjà présents conservés.
  {
    const r = await convertPhotos(db);
    const ko = (b: number) => `${Math.round(b / 1024)} Ko`;
    console.log(`[Photos WebP] ${r.total} fichier(s) : ${r.converted} converti(s) (${ko(r.before)} → ${ko(r.after)}), ${r.kept} déjà présent(s), ${r.failed} en échec (adresse d'origine conservée)${r.failures.length ? " ; " + r.failures.join(" ; ") : ""}`);
  }
  await reportProblems(db, startedAt);
  const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  console.log(`\nCatalogue : ${n("SELECT COUNT(*) n FROM models WHERE is_test=0")} modèles, ${n("SELECT COUNT(*) n FROM offers WHERE available=1 AND is_test=0")} offres actives, ${n("SELECT COUNT(DISTINCT model_id) n FROM media")} modèles illustrés.`);
  if (args.includes("--deploy")) {
    // Contrôle qualité avant mise en ligne : en cas d'échec, le build s'arrête et la version en ligne est conservée.
    const minOffers = Number(process.env.MIN_ACTIVE_OFFERS ?? 50);
    const minModels = Number(process.env.MIN_MODELS ?? 200);
    const cutoff = new Date(Date.now() - 7 * 864e5).toISOString();
    const offers = (db.prepare("SELECT COUNT(*) n FROM offers WHERE available=1 AND is_test=0 AND checked_at >= ?").get(cutoff) as { n: number }).n;
    const models = n("SELECT COUNT(*) n FROM models WHERE is_test=0");
    // Marques : aucune ne doit disparaître du site en ligne sans raison réelle (fin de publication de tous ses modèles).
    // Liste en ligne lue sur /api/sante ; si le site ne répond pas, le contrôle est sauté (signalé dans le journal).
    // ALLOW_BRAND_LOSS=marque1,marque2 autorise un retrait volontaire.
    let lostBrands: string[] = [];
    try {
      const res = await fetch(`${OFFICIAL_URL}/api/sante`, { headers: { "User-Agent": botUserAgent() }, signal: AbortSignal.timeout(15_000) });
      const online = ((await res.json()) as { marques?: string[] }).marques;
      if (Array.isArray(online)) {
        const allowed = new Set((process.env.ALLOW_BRAND_LOSS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
        lostBrands = unexplainedBrandLosses(db, online).filter((b) => !allowed.has(b));
        console.log(`[Marques] ${online.length} en ligne ; disparition inexpliquée : ${lostBrands.length ? lostBrands.join(", ") : "aucune"}`);
      } else console.log("[Marques] liste en ligne indisponible (première mise en ligne du contrôle) : contrôle sauté");
    } catch (e) {
      console.log(`[Marques] site en ligne injoignable (${(e as Error).message}) : contrôle sauté`);
    }
    finalizeForDeploy(db);
    db.close();
    if (lostBrands.length) {
      console.error(`Contrôle qualité refusé : marque(s) ${lostBrands.join(", ")} sans aucun smartphone publié alors que leur période de publication n'est pas terminée (source ou preuve manquante ce jour-là ?). Déploiement annulé, la version en ligne est conservée. Retrait voulu : ALLOW_BRAND_LOSS=${lostBrands.join(",")}.`);
      process.exit(1);
    }
    if (offers < minOffers || models < minModels) {
      console.error(`Contrôle qualité refusé : ${offers} offres récentes (minimum ${minOffers}), ${models} modèles (minimum ${minModels}). Déploiement annulé, la version en ligne est conservée.`);
      process.exit(1);
    }
    console.log(`Contrôle qualité validé : ${offers} offres récentes, ${models} modèles.`);
    return;
  }
  db.close();
}

// Exécuté seulement en ligne de commande (les tests importent les fonctions sans lancer l'import).
if (/import\.ts$/.test(process.argv[1] ?? "")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

/**
 * Classe de puce recalculée pour toute puce connue (y compris relevée sur une page officielle ou ajoutée par une
 * correction vérifiée) : indice PickJust de puissance (0–100), niveau 1–5 qui en découle et indice jeu, d'après le nom
 * de puce normalisé. Appelée après les relevés, puis de nouveau après les corrections vérifiées.
 */
function recomputeChipIndexes(db: DatabaseSync) {
  const { general: scores, gaming } = chipIndexes(readJson("chip-scores.json") as { mesures: ChipMeasures });
  const put = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?, ?, ?, 'annonce', 'Indice PickJust de puissance des puces (indicatif)', NULL, NULL, 'editorial')
      ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name`);
  for (const r of db.prepare("SELECT model_id, value FROM specs WHERE key='chip' AND kind='annonce'").all() as { model_id: string; value: string }[]) {
    const sc = chipScore(JSON.parse(r.value), scores);
    if (sc === null) continue;
    put.run(r.model_id, "chip_score", JSON.stringify(sc));
    put.run(r.model_id, "chip_tier", JSON.stringify(tierFromScore(sc)));
    const gm = chipScore(JSON.parse(r.value), gaming);
    if (gm !== null) put.run(r.model_id, "chip_gaming", JSON.stringify(gm));
  }
}
