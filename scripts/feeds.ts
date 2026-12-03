/**
 * Flux produits marchands autorisés (affiliation) — Awin « Create-a-Feed » ou tout flux CSV équivalent.
 *
 * Configuration privée dans .env.local (jamais envoyé au navigateur, ignoré par git) :
 *   MERCHANT_FEEDS="awin|https://productdata.awin.com/datafeed/download/apikey/…/compression/gzip/"
 *   (plusieurs flux séparés par un saut de ligne ou un point-virgule ; le préfixe sert de nom de source)
 *   Flux enrichi Awin au format Google (JSON Lines, https://help.awin.com/developers/docs/enhanced-feeds-prod-spec) :
 *   MERCHANT_FEEDS="awin-x|https://api.awin.com/publishers/{PUBLISHER_ID}/awinfeeds/download/{ADVERTISER_ID}-retail-fr_FR.jsonl"
 *   avec AWIN_API_TOKEN (jeton « Bearer » du compte éditeur). Limite documentée : 5 requêtes par minute.
 *
 * Rattachement d'une ligne à une variante, seulement par identifiant fabricant :
 *  1. GTIN/EAN exact ou référence fabricant (MPN) exacte, tous deux tirés d'Open Icecat (table product_ids) ;
 *  2. la capacité lue dans le libellé, si elle existe, doit être celle de l'identifiant ;
 *  3. l'état (neuf, reconditionné) doit être indiqué par le flux.
 * Tout le reste est mis de côté, jamais importé : une ligne reconnue seulement par son nom, un EAN et un MPN
 * qui désignent deux variantes, une capacité contradictoire, un état absent. La liste est écrite pour contrôle.
 * Réimport sans doublon : l'identifiant d'offre est stable (source + identifiant produit du marchand) et
 * les offres absentes du nouveau flux sortent des recommandations (available=0), sans suppression.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { DatabaseSync } from "node:sqlite";
import { normalize } from "../src/lib/text";
import { ensureProductIds } from "./icecat";

export interface FeedRow {
  name: string;
  brand: string | null;
  ean: string | null;
  /** Référence fabricant (Awin : mpn / model_number). */
  mpn: string | null;
  /** Image fournie par le marchand dans le flux (licence d'affiliation), conservée avec sa source. */
  image: string | null;
  price: number | null;
  shipping: number | null;
  seller: string;
  url: string;
  inStock: boolean | null;
  condition: "neuf" | "reconditionne" | "occasion" | null;
  id: string;
  /** Champs du flux enrichi (format Google) ; absents des flux CSV classiques. */
  color?: string | null;
  /** Capacité déclarée par le marchand (product_detail), à défaut lue dans le libellé. */
  storageGb?: number | null;
  ramGb?: number | null;
  /** Numéro d'enregistrement EPREL (certification European_Commission / EPREL). */
  eprel?: string | null;
  productType?: string | null;
  currency?: string | null;
  /** Format du flux : « google-jsonl » (état facultatif pour le neuf, documenté) ou « csv ». */
  format?: "google-jsonl" | "csv";
  /** Texte libre (titre, catégorie, description) servant à détecter une contradiction avec l'état « neuf ». */
  text?: string;
}

/** Analyse CSV minimale (guillemets, virgules ou points-virgules, retours ligne entre guillemets). */
export function parseCsv(text: string): Record<string, string>[] {
  const firstLine = text.slice(0, text.indexOf("\n"));
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("|") && !firstLine.includes(",") ? "|" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), (r[i] ?? "").trim()])));
}

const pick = (r: Record<string, string>, keys: string[]) => keys.map((k) => r[k]).find((v) => v !== undefined && v !== "") ?? null;
const money = (s: string | null) => (s === null ? null : Number.isFinite(Number(s.replace(",", ".").replace(/[^\d.]/g, ""))) && /\d/.test(s) ? Number(s.replace(",", ".").replace(/[^\d.]/g, "")) : null);

/** Colonnes Awin et alias courants (Effiliation, Kelkoo, flux Google Shopping). */
export function toFeedRow(r: Record<string, string>): FeedRow | null {
  const name = pick(r, ["product_name", "title", "name", "nom"]);
  const url = pick(r, ["aw_deep_link", "deeplink", "link", "url", "lien"]);
  const price = money(pick(r, ["search_price", "store_price", "price", "sale_price", "prix"]));
  if (!name || !url || price === null) return null;
  const ship = pick(r, ["delivery_cost", "shipping_cost", "shipping", "frais_de_port"]);
  const stock = pick(r, ["in_stock", "stock_status", "availability", "disponibilite"]);
  // État absent du flux : inconnu (jamais « neuf » par défaut, un reconditionné garde souvent l'EAN du neuf).
  const cond = (pick(r, ["condition", "product_condition", "etat"]) ?? "").toLowerCase();
  return {
    name, url, price,
    brand: pick(r, ["brand_name", "brand", "marque"]),
    ean: pick(r, ["ean", "product_gtin", "gtin", "upc"])?.replace(/\D/g, "") || null,
    mpn: pick(r, ["mpn", "model_number", "manufacturer_part_number"])?.toUpperCase().replace(/\s+/g, "") || null,
    image: pick(r, ["merchant_image_url", "aw_image_url", "large_image", "image_link", "image_url"]),
    // Livraison : nombre explicite (0 compris) seulement ; une cellule vide reste « inconnue ».
    shipping: ship !== null && /\d/.test(ship) ? money(ship) : null,
    seller: pick(r, ["merchant_name", "merchant", "vendeur", "seller"]) ?? "Vendeur du flux",
    inStock: stock === null ? null : /^(1|yes|oui|true|in[ _]?stock|en stock|available)/i.test(stock),
    condition: /refurb|recondition/.test(cond) ? "reconditionne" : /used|occasion/.test(cond) ? "occasion" : /new|neuf/.test(cond) ? "neuf" : null,
    id: pick(r, ["aw_product_id", "merchant_product_id", "id", "sku"]) ?? url,
  };
}

/**
 * Flux enrichi Awin au format Google (JSON Lines) : un objet par ligne, champs regroupés en sections
 * (product_basic, identifiers…). La dernière ligne est « meta » (advertiser_id, advertiser_name) ou une erreur
 * {"error":500,…} si le téléchargement a été interrompu : dans ce cas le flux entier est refusé.
 */
export function parseAwinJsonl(text: string): { rows: Record<string, unknown>[]; meta: { advertiser_id?: string; advertiser_name?: string } | null } {
  const rows: Record<string, unknown>[] = [];
  let meta: { advertiser_id?: string; advertiser_name?: string } | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const o = JSON.parse(line) as Record<string, unknown>;
    if ("error" in o) throw new Error(`flux interrompu par Awin : ${String(o.message ?? o.error)}`);
    const flat = flatten(o);
    if ("advertiser_id" in flat && !("title" in flat) && !("id" in flat)) {
      meta = { advertiser_id: String(flat.advertiser_id), advertiser_name: flat.advertiser_name ? String(flat.advertiser_name) : undefined };
      continue;
    }
    rows.push(flat);
  }
  return { rows, meta };
}

/** Aplatit les sections : la première valeur trouvée pour chaque nom de champ ; tableaux et objets métier conservés tels quels. */
function flatten(o: unknown, out: Record<string, unknown> = {}): Record<string, unknown> {
  if (!o || typeof o !== "object" || Array.isArray(o)) return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (["product_detail", "certification", "shipping"].includes(k)) { if (!(k in out)) out[k] = v; continue; }
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, out);
    else if (!(k in out)) out[k] = Array.isArray(v) ? v : v === null || v === undefined ? "" : String(v);
  }
  return out;
}

const asList = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v && typeof v === "object" ? [v as T] : []);
const gb = (s: string) => {
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(go|gb|to|tb)\b/i);
  return m ? Math.round(Number(m[1].replace(",", ".")) * (/t/i.test(m[2]) ? 1024 : 1)) : null;
};

/** RAM lue dans un libellé : « 8 Go RAM », « 8GB+256GB », « 8 Go + 256 Go » (la plus petite des deux valeurs). */
export function ramFromLabel(label: string): number | null {
  const explicit = label.match(/(\d+)\s?(go|gb)\s*(de\s*)?(ram|mémoire vive)/i);
  if (explicit) return Number(explicit[1]);
  const pair = label.match(/\b(\d+)\s?(go|gb)?\s*\+\s*(\d+)\s?(go|gb|to|tb)\b/i);
  if (pair) {
    const a = Number(pair[1]);
    const b = Number(pair[3]) * (/t/i.test(pair[4]) ? 1024 : 1);
    return Math.min(a, b) <= 24 ? Math.min(a, b) : null;
  }
  return null;
}

/** Ligne du flux enrichi (format Google) → FeedRow, avec les champs utiles au rapprochement. */
export function toGoogleFeedRow(r: Record<string, unknown>, merchant: string | null): FeedRow | null {
  const str = (k: string) => (typeof r[k] === "string" && (r[k] as string).trim() ? (r[k] as string).trim() : null);
  const name = str("title");
  const url = str("link");
  const priceRaw = str("sale_price") ?? str("price");
  const price = money(priceRaw);
  if (!name || !url || price === null) return null;
  const currency = priceRaw?.match(/\b([A-Z]{3})\b/)?.[1] ?? null;
  const details = asList<{ attribute_name?: string; attribute_value?: string }>(r.product_detail);
  const detail = (re: RegExp) => details.find((d) => re.test(d.attribute_name ?? ""))?.attribute_value ?? null;
  const storageTxt = detail(/stockage|storage|capacit|mémoire interne|internal memory|\brom\b/i);
  const ramTxt = detail(/\bram\b|mémoire vive/i);
  const cert = asList<{ certification_authority?: string; certification_name?: string; certification_code?: string | number }>(r.certification)
    .find((c) => /eprel/i.test(c.certification_name ?? "") || /european_commission|^ec$/i.test(c.certification_authority ?? ""));
  const ship = asList<{ country?: string; price?: string }>(r.shipping).find((x) => !x.country || /^fr$/i.test(x.country));
  const cond = (str("condition") ?? "").toLowerCase();
  const avail = (str("availability") ?? "").toLowerCase();
  return {
    name, url, price, currency,
    brand: str("brand"),
    ean: str("gtin")?.replace(/\D/g, "") || null,
    mpn: str("mpn")?.toUpperCase().replace(/\s+/g, "") || null,
    image: str("image_link"),
    shipping: ship?.price && /\d/.test(ship.price) ? money(ship.price) : null,
    seller: merchant ?? "Vendeur du flux",
    inStock: avail ? /^in_?stock/.test(avail) : null,
    condition: cond === "refurbished" ? "reconditionne" : cond === "used" ? "occasion" : cond === "new" ? "neuf" : null,
    id: str("id") ?? url,
    color: str("color"),
    storageGb: (storageTxt ? gb(storageTxt) : null) ?? storageFromLabel(name),
    ramGb: (ramTxt ? gb(ramTxt) : null) ?? ramFromLabel(name),
    eprel: cert?.certification_code !== undefined ? String(cert.certification_code).replace(/\D/g, "") || null : null,
    productType: str("product_type"),
    format: "google-jsonl",
    text: [name, str("product_type"), str("description")].filter(Boolean).join(" "),
  };
}

/** Lit un flux : JSON Lines (flux enrichi Awin) ou CSV (Create-a-Feed et équivalents). */
export function parseFeed(text: string): FeedRow[] {
  if (text.trimStart().startsWith("{")) {
    const { rows, meta } = parseAwinJsonl(text);
    return rows.map((r) => toGoogleFeedRow(r, meta?.advertiser_name ?? null)).filter((r): r is FeedRow => r !== null);
  }
  return parseCsv(text).map(toFeedRow).filter((r): r is FeedRow => r !== null).map((r) => ({ ...r, format: "csv" as const }));
}

// ───────────────────────── État absent : règle par annonceur ─────────────────────────
/**
 * Règles vérifiées par annonceur (data/sources/annonceurs-flux.json, versionné). Un produit sans état n'est compté
 * « neuf » que si : le flux est au format Google (où l'état est « facultatif pour les produits neufs » selon la
 * documentation Awin), une règle vérifiée de CET annonceur l'autorise (source et date de vérification obligatoires),
 * et rien dans la ligne ne le contredit. Sinon la ligne reste en attente.
 */
export interface AdvertiserRule { etat_absent_vaut_neuf?: boolean; source?: string; verifie_le?: string }
const CONTRADICTS_NEW = /reconditionn|refurb|occasion|seconde main|\bused\b|remis à neuf|comme neuf|grade\s?[a-d]\b|très bon état|bon état|reacondicionado|ricondizionato|generalüberholt|pre-?owned|open box|déballé|ex-?démo|reconditioned/i;

export function loadAdvertiserRules(root = process.cwd()): Record<string, AdvertiserRule> {
  const f = path.join(root, "data", "sources", "annonceurs-flux.json");
  return fs.existsSync(f) ? ((JSON.parse(fs.readFileSync(f, "utf8")).annonceurs ?? {}) as Record<string, AdvertiserRule>) : {};
}

/** État retenu pour une ligne sans état : « neuf » seulement si les trois conditions sont réunies, sinon null et le motif. */
export function implicitNew(r: FeedRow, rule: AdvertiserRule | undefined): { condition: "neuf" | null; reason: string } {
  if (r.condition) return { condition: null, reason: "état déjà indiqué" };
  if (CONTRADICTS_NEW.test(r.text ?? r.name)) return { condition: null, reason: "état absent et ligne évoquant un produit non neuf" };
  if (r.format !== "google-jsonl") return { condition: null, reason: "état (neuf ou reconditionné) non indiqué" };
  if (!rule?.etat_absent_vaut_neuf || !rule.source || !rule.verifie_le) return { condition: null, reason: "état (neuf ou reconditionné) non indiqué ; aucune règle vérifiée de l'annonceur" };
  return { condition: "neuf", reason: `état absent : neuf selon la règle vérifiée de l'annonceur (${rule.verifie_le})` };
}

export interface ModelRef { id: string; name: string; brand: string }
const SUFFIXES = ["pro", "plus", "ultra", "max", "lite", "fe", "mini", "edge", "fold", "flip", "neo", "5g", "4g", "s", "a", "e", "r", "t"];

/** Modèle le plus spécifique dont tous les mots figurent dans le libellé, sans suffixe orphelin. */
export function matchModel(label: string, brand: string | null, models: ModelRef[]): ModelRef | null {
  const words = normalize(label).split(" ");
  const cands = models
    .filter((m) => !brand || normalize(m.brand) === normalize(brand) || normalize(label).includes(normalize(m.brand)))
    .filter((m) => {
      const mw = normalize(m.name).split(" ");
      // tous les mots du modèle, dans l'ordre, consécutifs
      for (let i = 0; i + mw.length <= words.length; i++) {
        if (mw.every((w, j) => words[i + j] === w)) {
          const next = words[i + mw.length];
          return !(next && SUFFIXES.includes(next));
        }
      }
      return false;
    })
    .sort((a, b) => b.name.length - a.name.length);
  return cands[0] ?? null;
}

/** Capacité de stockage lue dans le libellé : unique valeur ≥ 32 Go (la RAM est plus petite). */
export function storageFromLabel(label: string): number | null {
  const caps = [...label.matchAll(/(\d+)\s?(go|gb|to|tb)\b/gi)].map((m) => Number(m[1]) * (/t/i.test(m[2]) ? 1024 : 1)).filter((g) => g >= 32);
  const uniq = [...new Set(caps)];
  return uniq.length === 1 ? uniq[0] : null;
}

export function configuredFeeds(env = process.env.MERCHANT_FEEDS ?? ""): { name: string; url: string }[] {
  return env.split(/[;\n]/).map((s) => s.trim()).filter(Boolean).map((s, i) => {
    const [name, ...rest] = s.split("|");
    return rest.length ? { name: name.trim(), url: rest.join("|").trim() } : { name: `flux-${i + 1}`, url: s };
  });
}

let lastAwinApiCall = 0;
export async function downloadFeed(url: string): Promise<string> {
  const headers: Record<string, string> = {};
  if (/^https:\/\/api\.awin\.com\//.test(url)) {
    const token = process.env.AWIN_API_TOKEN?.trim();
    if (!token) throw new Error("AWIN_API_TOKEN absent : flux enrichi Awin non téléchargé");
    headers.Authorization = `Bearer ${token}`;
    // 5 requêtes par minute au plus (documentation Awin) : un téléchargement toutes les 13 s.
    const wait = lastAwinApiCall + 13_000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAwinApiCall = Date.now();
  }
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return (buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf).toString("utf8");
}

export interface SetAside { source: string; id: string; name: string; ean: string | null; mpn: string | null; reason: string; row?: FeedRow }

/** Numéro d'enregistrement EPREL → fiche du catalogue (lu dans la source des valeurs EPREL déjà rattachées). */
export function eprelRegistrations(db: DatabaseSync): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of db.prepare("SELECT DISTINCT model_id, source_url FROM specs WHERE source_url LIKE 'https://eprel.ec.europa.eu/screen/product/%'").all() as { model_id: string; source_url: string }[]) {
    const reg = r.source_url.match(/\/(\d+)$/)?.[1];
    if (reg) m.set(reg, r.model_id);
  }
  return m;
}

export function feedToOffers(db: DatabaseSync, source: string, rows: FeedRow[], stats: { notes: string[]; setAside?: SetAside[] }, rule?: AdvertiserRule) {
  ensureProductIds(db);
  const ids = db.prepare("SELECT scheme, value, model_id, storage_gb FROM product_ids WHERE scheme IN ('gtin','mpn')").all() as { scheme: string; value: string; model_id: string; storage_gb: number | null }[];
  const byEprel = eprelRegistrations(db);
  const byGtin = new Map(ids.filter((r) => r.scheme === "gtin").map((r) => [r.value, r]));
  const byMpn = new Map(ids.filter((r) => r.scheme === "mpn").map((r) => [r.value.toUpperCase().replace(/\s+/g, ""), r]));
  const setAside: SetAside[] = [];
  const aside = (r: FeedRow, reason: string) => setAside.push({ source, id: r.id, name: r.name, ean: r.ean, mpn: r.mpn, reason, row: r });
  let occasion = 0;
  const offers = [];
  const images: { modelId: string; url: string; pageUrl: string; seller: string }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.condition === "occasion") { occasion++; continue; }
    if (seen.has(r.id)) { aside(r, "identifiant produit en double dans le flux"); continue; }
    seen.add(r.id);
    const g = r.ean ? byGtin.get(r.ean) ?? byGtin.get(r.ean.padStart(13, "0")) : undefined;
    const p = r.mpn ? byMpn.get(r.mpn) : undefined;
    const hit = g ?? p;
    if (r.currency && r.currency !== "EUR") { aside(r, `prix en ${r.currency}, pas en euros`); continue; }
    if (!hit) { aside(r, r.ean || r.mpn ? "EAN ou référence fabricant inconnus du catalogue" : "ni EAN ni référence fabricant"); continue; }
    const eprelModel = r.eprel ? byEprel.get(r.eprel) : undefined;
    if (eprelModel && eprelModel !== hit.model_id) { aside(r, `numéro EPREL ${r.eprel} (${eprelModel}) contraire à l'identifiant (${hit.model_id})`); continue; }
    if (g && p && (g.model_id !== p.model_id || g.storage_gb !== p.storage_gb)) { aside(r, `EAN (${g.model_id} ${g.storage_gb} Go) et référence (${p.model_id} ${p.storage_gb} Go) divergent`); continue; }
    if (!hit.storage_gb) { aside(r, "capacité absente de l'identifiant"); continue; }
    const label = r.storageGb ?? storageFromLabel(r.name);
    if (label !== null && label !== hit.storage_gb) { aside(r, `capacité du libellé (${label} Go) différente de l'identifiant (${hit.storage_gb} Go)`); continue; }
    let condition = r.condition;
    if (!condition) {
      const imp = implicitNew(r, rule);
      if (!imp.condition) { aside(r, imp.reason); continue; }
      condition = imp.condition;
    }
    offers.push({
      id: `${source}:${r.id}`, modelId: hit.model_id, storageGb: hit.storage_gb, capacityStatus: "confirmee" as const, condition,
      seller: r.seller, platform: `flux ${source}`, price: r.price!, shipping: r.shipping,
      shippingStatus: (r.shipping === null ? "inconnue" : r.shipping === 0 ? "gratuite_annoncee" : "payante") as "inconnue" | "gratuite_annoncee" | "payante",
      shippingNote: r.shipping === null ? "Frais de livraison absents du flux" : `Frais de livraison indiqués dans le flux ${source}`,
      mandatoryFees: 0, stock: (r.inStock === null ? "inconnu" : r.inStock ? "en_stock" : "rupture") as "inconnu" | "en_stock" | "rupture",
      color: r.color ?? null, grade: null, batteryNote: null, warranty: null, returnsPolicy: null, url: r.url, source,
      variantLabel: g ? `EAN ${r.ean}` : `Réf. ${r.mpn}`,
    });
    if (r.image && /^https:\/\//.test(r.image)) images.push({ modelId: hit.model_id, url: r.image, pageUrl: r.url, seller: r.seller });
  }
  stats.notes.push(`${rows.length} lignes, ${offers.length} offres rattachées par identifiant ; ${setAside.length} mises de côté, ${occasion} occasion ignorées`);
  if (stats.setAside) stats.setAside.push(...setAside);
  return Object.assign(offers, { images });
}

/**
 * Images des lignes rattachées : enregistrées avec leur source (page marchande) et leur licence, en qualité « marchand ».
 * Elles n'apparaissent pas sur les cartes (réservées aux visuels détourés) et restent « non vérifiées » tant
 * qu'elles n'ont pas été contrôlées dans /admin. Réimport : même (modèle, URL) → mise à jour de la date seulement.
 */
export function saveFeedImages(db: DatabaseSync, source: string, images: { modelId: string; url: string; pageUrl: string; seller: string }[], now = new Date().toISOString()) {
  const ins = db.prepare(`INSERT INTO media (model_id, kind, view, url, thumb_url, color, license, author, source_url, provider, checked_at, uploaded_at, quality)
    VALUES (?, 'photo', NULL, ?, NULL, NULL, ?, ?, ?, ?, ?, NULL, 'marchand') ON CONFLICT(model_id, url) DO UPDATE SET checked_at=excluded.checked_at, source_url=excluded.source_url`);
  for (const i of images) ins.run(i.modelId, i.url, `Image fournie par le marchand dans le flux d'affiliation ${source}`, i.seller, i.pageUrl, `Flux ${source}`, now);
  return images.length;
}

/** Liste des lignes mises de côté, pour contrôle manuel (fichier local non versionné). */
export function setAsideCsv(list: SetAside[]): string {
  const esc = (v: string | null) => `"${(v ?? "").replace(/"/g, '""')}"`;
  return ["source,id_produit,libelle,ean,reference,motif", ...list.map((x) => [x.source, x.id, x.name, x.ean, x.mpn, x.reason].map(esc).join(","))].join("\n") + "\n";
}
