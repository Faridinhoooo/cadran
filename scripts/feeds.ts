/**
 * Flux produits marchands autorisés (affiliation) — Awin « Create-a-Feed » ou tout flux CSV équivalent.
 *
 * Configuration privée dans .env.local (jamais envoyé au navigateur, ignoré par git) :
 *   MERCHANT_FEEDS="awin|https://productdata.awin.com/datafeed/download/apikey/…/compression/gzip/"
 *   (plusieurs flux séparés par un saut de ligne ou un point-virgule ; le préfixe sert de nom de source)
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
import zlib from "node:zlib";
import type { DatabaseSync } from "node:sqlite";
import { normalize } from "../src/lib/text";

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
    inStock: stock === null ? null : /^(1|yes|oui|true|in ?stock|en stock|available)/i.test(stock),
    condition: /refurb|recondition/.test(cond) ? "reconditionne" : /used|occasion/.test(cond) ? "occasion" : /new|neuf/.test(cond) ? "neuf" : null,
    id: pick(r, ["aw_product_id", "merchant_product_id", "id", "sku"]) ?? url,
  };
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

export async function downloadFeed(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return (buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf).toString("utf8");
}

export interface SetAside { source: string; id: string; name: string; ean: string | null; mpn: string | null; reason: string }

export function feedToOffers(db: DatabaseSync, source: string, rows: FeedRow[], stats: { notes: string[]; setAside?: SetAside[] }) {
  const ids = db.prepare("SELECT scheme, value, model_id, storage_gb FROM product_ids WHERE scheme IN ('gtin','mpn')").all() as { scheme: string; value: string; model_id: string; storage_gb: number | null }[];
  const byGtin = new Map(ids.filter((r) => r.scheme === "gtin").map((r) => [r.value, r]));
  const byMpn = new Map(ids.filter((r) => r.scheme === "mpn").map((r) => [r.value.toUpperCase().replace(/\s+/g, ""), r]));
  const setAside: SetAside[] = [];
  const aside = (r: FeedRow, reason: string) => setAside.push({ source, id: r.id, name: r.name, ean: r.ean, mpn: r.mpn, reason });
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
    if (!hit) { aside(r, r.ean || r.mpn ? "EAN ou référence fabricant inconnus du catalogue" : "ni EAN ni référence fabricant"); continue; }
    if (g && p && (g.model_id !== p.model_id || g.storage_gb !== p.storage_gb)) { aside(r, `EAN (${g.model_id} ${g.storage_gb} Go) et référence (${p.model_id} ${p.storage_gb} Go) divergent`); continue; }
    if (!hit.storage_gb) { aside(r, "capacité absente de l'identifiant"); continue; }
    const label = storageFromLabel(r.name);
    if (label !== null && label !== hit.storage_gb) { aside(r, `capacité du libellé (${label} Go) différente de l'identifiant (${hit.storage_gb} Go)`); continue; }
    if (!r.condition) { aside(r, "état (neuf ou reconditionné) non indiqué"); continue; }
    offers.push({
      id: `${source}:${r.id}`, modelId: hit.model_id, storageGb: hit.storage_gb, capacityStatus: "confirmee" as const, condition: r.condition,
      seller: r.seller, platform: `flux ${source}`, price: r.price!, shipping: r.shipping,
      shippingStatus: (r.shipping === null ? "inconnue" : r.shipping === 0 ? "gratuite_annoncee" : "payante") as "inconnue" | "gratuite_annoncee" | "payante",
      shippingNote: r.shipping === null ? "Frais de livraison absents du flux" : `Frais de livraison indiqués dans le flux ${source}`,
      mandatoryFees: 0, stock: (r.inStock === null ? "inconnu" : r.inStock ? "en_stock" : "rupture") as "inconnu" | "en_stock" | "rupture",
      color: null, grade: null, batteryNote: null, warranty: null, returnsPolicy: null, url: r.url, source,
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
