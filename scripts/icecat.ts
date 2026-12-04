import fs from "node:fs";
import path from "node:path";
import { normalize } from "../src/lib/text";
/**
 * Open Icecat — fiches produit fournies par les fabricants (catalogue ouvert, réutilisation autorisée).
 *
 * Identifiant : ICECAT_USERNAME (par défaut le compte public « openIcecat-live »).
 * Clé facultative : ICECAT_APP_KEY (Full Icecat) pour les marques non couvertes par Open Icecat.
 * Les deux se configurent dans .env.local (jamais exposé au navigateur).
 *
 * Recherche par code fabricant exact (MPN, ex. SM-A176BZBAEUB) ou par GTIN : la fiche correspond donc à la
 * variante exacte (capacité, coloris). Les valeurs Icecat complètent les champs absents et ne remplacent
 * jamais une valeur relevée sur la page officielle du constructeur.
 */
import type { DatabaseSync } from "node:sqlite";

type Stats = { added: number; updated: number; notes: string[] };
const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString();

export interface IcecatFeature {
  Feature: { ID: string | number; Name: { Value: string } };
  PresentationValue?: string;
  Value?: string;
}
export interface IcecatGalleryItem { Pic?: string; Pic500x500?: string; ThumbPic?: string; IsMain?: string; IsPrivate?: string | number; Type?: string }
export interface IcecatProduct {
  GeneralInfo: { IcecatId: number; Brand: string; BrandPartCode: string; GTIN?: string[]; Title: string };
  Image?: { Pic500x500?: string; HighPic?: string; LowPic?: string };
  FeaturesGroups: { Features: IcecatFeature[] }[];
  /** Liste complète des EAN de la fiche (IsApproved : validé par Icecat). */
  GTINs?: { GTIN: string; IsApproved?: boolean }[];
  /** Galerie d'images de la fiche ; IsPrivate ≠ 0 : image non diffusée en Open Icecat. */
  Gallery?: IcecatGalleryItem[];
}

/** Mention imposée par l'Open Content License d'Icecat (§ 1 et § 5) sur chaque contenu repris. */
export const ICECAT_LICENSE = `Open Icecat, Open Content License — fiche fabricant © Icecat, fournie « en l'état » (as is), sans garantie`;

/** Table des identifiants commerciaux et réglementaires, avec la variante exacte qu'ils désignent. */
export function ensureProductIds(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS product_ids (
    scheme TEXT NOT NULL, value TEXT NOT NULL, model_id TEXT NOT NULL, storage_gb INTEGER, source TEXT NOT NULL, checked_at TEXT NOT NULL,
    PRIMARY KEY (scheme, value))`);
  const cols = new Set((db.prepare("PRAGMA table_info(product_ids)").all() as { name: string }[]).map((c) => c.name));
  for (const [c, t] of [["ram_gb", "INTEGER"], ["color", "TEXT"], ["region", "TEXT"]] as const)
    if (!cols.has(c)) db.exec(`ALTER TABLE product_ids ADD COLUMN ${c} ${t}`);
}

/** Code de marché d'une référence Samsung complète : SM-A566BZKAEUB → « EUB » (variante européenne). */
export function samsungRegion(mpn: string): string | null {
  return mpn.toUpperCase().match(/^SM-[A-Z]\d{3}[A-Z0-9]{1,2}[A-Z]{3}([A-Z]{3})$/)?.[1] ?? null;
}

/** Code de base Samsung : SM-A566BZKAEUB → SM-A566B. */
export function samsungBase(mpn: string): string | null {
  const m = mpn.toUpperCase().match(/^(SM-[A-Z]\d{3}[A-Z0-9]{1,2})[A-Z]{3}[A-Z]{3}$/);
  return m ? m[1] : null;
}

const EN_MONTHS: Record<string, number> = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const n = (s: string | undefined) => (s ? Number(s.replace(/\s/g, "").replace(",", ".").match(/[\d.]+/)?.[0]) : NaN);

/** Correspondance par identifiant de caractéristique Icecat (indépendant de la langue). */
export function mapIcecat(p: IcecatProduct) {
  const byId = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const g of p.FeaturesGroups ?? [])
    for (const f of g.Features ?? []) {
      const v = f.PresentationValue ?? f.Value ?? "";
      byId.set(String(f.Feature.ID), v);
      byName.set(f.Feature.Name.Value.toLowerCase(), v);
    }
  const v: Record<string, unknown> = {};
  const size = byId.get("944")?.match(/\(([\d.,]+)"\)/);
  if (size) v.screen_in = n(size[1]);
  const res = byId.get("1585")?.match(/(\d+)\s*x\s*(\d+)/);
  if (res) v.resolution = `${Math.max(+res[1], +res[2])} × ${Math.min(+res[1], +res[2])}`;
  if (byId.get("46952")) v.screen_tech = byId.get("46952");
  if (byId.get("7450")) v.refresh_hz = n(byId.get("7450"));
  const fam = byId.get("2196")?.replace(/^Samsung |^Qualcomm |^MediaTek |^Google /i, "");
  if (fam && byId.get("47")) v.chip = `${fam} ${byId.get("47")}`.trim();
  if (byId.get("7861")) v.ram_gb = n(byId.get("7861"));
  if (byId.get("730")) v.expandable = true;
  let cams = (["12435", "27588", "35935"].map((id) => byId.get(id)).filter(Boolean) as string[]).map((c) => n(c));
  const stab = `${byId.get("8062") ?? ""} ${byId.get("1578") ?? ""}`;
  if (/optical|optique|OIS/i.test(stab)) v.ois = true;
  const optZoom = byName.get("zoom optique");
  if (optZoom) v.optical_zoom = n(optZoom);
  // « Zoom 2x qualité optique » de Samsung : recadrage du capteur principal (50 Mpx ou plus), pas un téléobjectif.
  // Icecat le déclare comme zoom optique 2 et répète le capteur principal en troisième caméra.
  if (v.optical_zoom === 2 && cams.length === 3 && cams[2] === cams[0] && cams[0] >= 48) {
    v.optical_zoom = 1;
    cams = cams.slice(0, 2);
  }
  if (cams.length) v.cameras = cams.map((c) => `${c} Mpx`).join(" + ");
  if (byId.get("40629")) v.five_g = /5G/.test(byId.get("40629")!);
  if (/eSIM/i.test(`${byId.get("9166") ?? ""} ${byName.get("type de carte sim") ?? ""}`)) v.esim = true;
  const nfc = byName.get("communication en champ proche (nfc)") ?? byName.get("nfc");
  if (nfc === "Oui" || nfc === "Non") v.nfc = nfc === "Oui";
  if (byId.get("909")) v.battery_mah = n(byId.get("909"));
  if (byId.get("48507")) v.charge_w = n(byId.get("48507"));
  const wl = byName.get("recharge sans fil");
  if (wl === "Oui" || wl === "Non") v.wireless = wl === "Oui";
  if (byId.get("7900")) v.ip = byId.get("7900");
  if (byId.get("1464")) v.height_mm = n(byId.get("1464"));
  if (byId.get("1649")) v.width_mm = n(byId.get("1649"));
  if (byId.get("1650")) v.thickness_mm = n(byId.get("1650"));
  if (byId.get("94")) v.weight_g = n(byId.get("94"));
  for (const k of Object.keys(v)) if (typeof v[k] === "number" && !Number.isFinite(v[k] as number)) delete v[k];
  const storage = byId.get("8730")?.match(/(\d+)\s*(Go|To|GB|TB)/i);
  const ramGb = typeof v.ram_gb === "number" && v.ram_gb > 0 ? v.ram_gb : null;
  // Haute définition pour l'affichage en grand (fiche), 500 px pour les vignettes et la navigation.
  const main = p.Image?.HighPic || p.Image?.Pic500x500 || p.Image?.LowPic || null;
  const mainThumb = p.Image?.Pic500x500 || main;
  const sec = byId.get("45537")?.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  return {
    specs: v,
    storageGb: storage ? Number(storage[1]) * (/T/i.test(storage[2]) ? 1024 : 1) : null,
    securityEnd: sec && EN_MONTHS[sec[2].toLowerCase()] ? `${sec[3]}-${String(EN_MONTHS[sec[2].toLowerCase()]).padStart(2, "0")}-${sec[1].padStart(2, "0")}` : null,
    gtins: [...new Set([...(p.GeneralInfo.GTIN ?? []), ...(p.GTINs ?? []).filter((g) => g.IsApproved !== false).map((g) => g.GTIN)])]
      .map((g) => g.replace(/\D/g, "")).filter((g) => g.length >= 8),
    ramGb,
    color: byId.get("1766") ?? null,
    colorName: byId.get("17956") ?? null,
    image: main,
    imageThumb: mainThumb,
    // Galerie : images produit publiques seulement (IsPrivate = 0), hors image principale déjà retenue.
    gallery: (p.Gallery ?? [])
      .filter((g) => String(g.IsPrivate ?? "0") === "0" && (g.Type ?? "ProductImage") === "ProductImage" && g.IsMain !== "Y")
      .map((g) => ({ url: g.Pic || g.Pic500x500 || "", thumb: g.Pic500x500 || g.ThumbPic || null }))
      .filter((g) => /^https:\/\//.test(g.url) && g.url !== main),
  };
}

const GALLERY_MAX = 8;

/**
 * Photos Icecat d'un modèle : url = haute définition (affichage en grand), thumb_url = 500 px (vignettes).
 * Une ligne déjà enregistrée en 500 px pour la même image est mise à niveau au lieu d'être dupliquée.
 */
export function saveIcecatMedia(db: DatabaseSync, modelId: string, m: Pick<ReturnType<typeof mapIcecat>, "image" | "imageThumb" | "gallery">, brand: string, src: string, stats: Stats) {
  const upgrade = db.prepare("UPDATE OR IGNORE media SET url=?, thumb_url=? WHERE model_id=? AND url=? AND provider='Icecat'");
  if (m.image) {
    if (m.imageThumb && m.imageThumb !== m.image) upgrade.run(m.image, m.imageThumb, modelId, m.imageThumb);
    db.prepare(`INSERT INTO media (model_id, kind, view, url, thumb_url, license, author, source_url, provider, checked_at, quality)
        VALUES (?, 'photo', 'face', ?, ?, ?, ?, ?, 'Icecat', ?, 'detoure')
      ON CONFLICT(model_id, url) DO UPDATE SET checked_at=excluded.checked_at, license=excluded.license, thumb_url=excluded.thumb_url`).run(modelId, m.image, m.imageThumb ?? m.image, ICECAT_LICENSE, brand, src, now());
    stats.added++;
  }
  // Galerie de la même fiche (même licence) : autres vues du modèle exact, réservées à la fiche détaillée
  // (qualité « photo » : jamais utilisées comme vignette de carte, qui reste le visuel principal détouré).
  for (const g of m.gallery.slice(0, GALLERY_MAX)) {
    if (g.thumb && g.thumb !== g.url) upgrade.run(g.url, g.thumb, modelId, g.thumb);
    const res = db.prepare(`INSERT INTO media (model_id, kind, view, url, thumb_url, license, author, source_url, provider, checked_at, quality)
        VALUES (?, 'photo', 'autre', ?, ?, ?, ?, ?, 'Icecat', ?, 'photo')
      ON CONFLICT(model_id, url) DO UPDATE SET checked_at=excluded.checked_at, license=excluded.license, thumb_url=excluded.thumb_url`).run(modelId, g.url, g.thumb ?? g.url, ICECAT_LICENSE, brand, src, now());
    stats.added += Number(res.changes);
  }
}

type Variant = { storage_gb: number | null; ram_gb: number | null; color: string | null; region: string | null };

/**
 * Enregistre un identifiant (EAN ou référence) pour une variante exacte. Un identifiant déjà rattaché à un AUTRE
 * modèle ou à une autre capacité n'est jamais réattribué : le conflit est signalé et l'identifiant laissé en l'état.
 */
export function saveVariantId(db: DatabaseSync, scheme: "gtin" | "mpn", value: string, modelId: string, v: Variant, stats: Stats, source = "Open Icecat") {
  const prev = db.prepare("SELECT model_id, storage_gb FROM product_ids WHERE scheme=? AND value=?").get(scheme, value) as { model_id: string; storage_gb: number | null } | undefined;
  if (prev && (prev.model_id !== modelId || (prev.storage_gb && v.storage_gb && prev.storage_gb !== v.storage_gb))) {
    stats.notes.push(`${scheme === "gtin" ? "EAN" : "référence"} ${value} déjà rattaché à ${prev.model_id} ${prev.storage_gb ?? "?"} Go, différent de ${modelId} ${v.storage_gb ?? "?"} Go — non modifié`);
    return false;
  }
  db.prepare(`INSERT INTO product_ids (scheme, value, model_id, storage_gb, source, checked_at, ram_gb, color, region) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(scheme, value) DO UPDATE SET storage_gb=COALESCE(product_ids.storage_gb, excluded.storage_gb), ram_gb=COALESCE(excluded.ram_gb, product_ids.ram_gb),
      color=COALESCE(excluded.color, product_ids.color), region=COALESCE(excluded.region, product_ids.region), checked_at=excluded.checked_at`)
    .run(scheme, value, modelId, v.storage_gb, source, now(), v.ram_gb, v.color, v.region);
  return true;
}

export type IcecatLookup = { mpn: string; brand: string } | { gtin: string };

export async function fetchIcecat(q: IcecatLookup): Promise<{ ok: true; product: IcecatProduct } | { ok: false; reason: string }> {
  const user = process.env.ICECAT_USERNAME || "openIcecat-live";
  const params = new URLSearchParams({ UserName: user, Language: "fr" });
  if ("gtin" in q) params.set("GTIN", q.gtin);
  else {
    params.set("Brand", q.brand);
    params.set("ProductCode", q.mpn);
  }
  if (process.env.ICECAT_APP_KEY) params.set("app_key", process.env.ICECAT_APP_KEY);
  const res = await fetch(`https://live.icecat.biz/api?${params}`, { signal: AbortSignal.timeout(30_000) });
  const json = (await res.json().catch(() => null)) as { data?: IcecatProduct; Message?: string } | null;
  if (json?.data?.GeneralInfo) return { ok: true, product: json.data };
  return { ok: false, reason: json?.Message?.replace(/&[a-z]+;/g, " ") ?? `HTTP ${res.status}` };
}

/** Codes fabricant connus : Samsung les publie dans l'adresse de chaque offre (…-sm-a176bzbaeub/). */
export function samsungMpnFromUrl(url: string): string | null {
  const m = url.toLowerCase().match(/-(sm-[a-z0-9]{6,})\/?$/) ?? url.toLowerCase().match(/modelcode=(sm-[a-z0-9]{6,})/);
  return m ? m[1].toUpperCase() : null;
}

export async function importIcecat(db: DatabaseSync, stats: Stats, root = process.cwd()) {
  ensureProductIds(db);
  const targets = new Map<string, { modelId: string; storageGb: number; lookup: IcecatLookup }>();
  for (const r of db.prepare(`SELECT c.model_id, c.storage_gb, o.url, b.name brand FROM offers o JOIN configs c ON c.id=o.config_id
      JOIN models m ON m.id=c.model_id JOIN brands b ON b.id=m.brand_id WHERE o.is_test=0 AND o.source='samsung-fr'`).all() as { model_id: string; storage_gb: number; url: string; brand: string }[]) {
    const mpn = samsungMpnFromUrl(r.url);
    if (mpn) targets.set(mpn, { modelId: r.model_id, storageGb: r.storage_gb, lookup: { mpn, brand: r.brand } });
  }
  for (const r of db.prepare("SELECT value, model_id, storage_gb FROM product_ids WHERE scheme='gtin'").all() as { value: string; model_id: string; storage_gb: number }[])
    if (![...targets.values()].some((t) => t.modelId === r.model_id)) targets.set(r.value, { modelId: r.model_id, storageGb: r.storage_gb, lookup: { gtin: r.value } });

  const filled = new Set<string>();
  const reasons = new Map<string, number>();
  const apply = (key: string, t: { modelId: string; storageGb: number; lookup: IcecatLookup }, product: IcecatProduct) => {
    const r = { product };
    const m = mapIcecat(r.product);
    if (m.storageGb !== null && t.storageGb > 0 && m.storageGb !== t.storageGb) {
      stats.notes.push(`écart de capacité ${key} : Icecat ${m.storageGb} Go, offre ${t.storageGb} Go — fiche ignorée`);
      return;
    }
    const src = `https://icecat.biz/fr/p/${r.product.GeneralInfo.Brand.toLowerCase()}/${r.product.GeneralInfo.BrandPartCode.toLowerCase()}/${r.product.GeneralInfo.IcecatId}.html`;
    // Référence exacte : la fiche renvoyée doit porter le code interrogé (jamais une fiche voisine).
    if ("mpn" in t.lookup && r.product.GeneralInfo.BrandPartCode.toUpperCase() !== t.lookup.mpn.toUpperCase()) {
      stats.notes.push(`référence ${t.lookup.mpn} : Icecat renvoie ${r.product.GeneralInfo.BrandPartCode} — fiche ignorée`);
      return;
    }
    const variant = { storage_gb: m.storageGb ?? t.storageGb, ram_gb: m.ramGb, color: m.colorName ?? m.color, region: "mpn" in t.lookup ? samsungRegion(t.lookup.mpn) : null };
    for (const g of m.gtins) saveVariantId(db, "gtin", g, t.modelId, variant, stats);
    if ("mpn" in t.lookup) saveVariantId(db, "mpn", t.lookup.mpn, t.modelId, variant, stats);
    // Capacité de la fiche du code exact : elle reste connue même quand aucune offre n'est relevée ce jour-là
    // (sans offre, la validation technique ne doit pas perdre la variante). Ajout seulement, jamais de remplacement.
    // Seulement si le modèle n'a encore aucune variante : on ne mélange jamais ces capacités avec celles relevées ailleurs.
    const ram = typeof m.specs.ram_gb === "number" && m.specs.ram_gb > 0 ? m.specs.ram_gb : null;
    const hasConfigs = !!db.prepare("SELECT 1 FROM configs WHERE model_id=? AND storage_gb>0").get(t.modelId);
    if (m.storageGb !== null && m.storageGb > 0 && !hasConfigs) {
      db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ram_gb=COALESCE(configs.ram_gb, excluded.ram_gb)")
        .run(`${t.modelId}-${m.storageGb}`, t.modelId, m.storageGb, ram);
    }
    if (filled.has(t.modelId)) return;
    filled.add(t.modelId);
    // Complète uniquement : une valeur relevée sur la page du constructeur n'est jamais remplacée.
    for (const [k, v] of Object.entries(m.specs)) {
      const res = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,'annonce',?,?,?,'autorise')
        ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url,
        checked_at=excluded.checked_at, level='autorise' WHERE specs.level IN ('editorial', 'autorise')`).run(
        t.modelId, k, JSON.stringify(v), "Open Icecat — données fournies par le fabricant", src, today(),
      );
      stats.updated += Number(res.changes);
    }
    if (m.securityEnd)
      db.prepare(`INSERT INTO support (model_id, security_end, security_end_precision, source_name, source_url, checked_at, level)
          VALUES (?, ?, 'jour', 'Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant)', ?, ?, 'autorise')
        ON CONFLICT(model_id) DO UPDATE SET security_end=excluded.security_end, security_end_precision='jour', source_name=excluded.source_name,
          source_url=excluded.source_url, checked_at=excluded.checked_at, level='autorise' WHERE support.level NOT IN ('officiel', 'absence_verifiee')`).run(t.modelId, m.securityEnd, src, today());
    saveIcecatMedia(db, t.modelId, m, r.product.GeneralInfo.Brand, src, stats);
  };

  for (const [key, t] of targets) {
    let r: Awaited<ReturnType<typeof fetchIcecat>>;
    try {
      r = await fetchIcecat(t.lookup);
    } catch {
      continue;
    }
    await new Promise((res) => setTimeout(res, 250));
    if (!r.ok) {
      reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
      continue;
    }
    apply(key, t, r.product);
  }

  // Modèles Samsung sans offre en cours : codes de base (data/sources/samsung-codes.json) + suffixes de coloris/marché.
  // Une fiche n'est retenue que si le titre Icecat nomme le modèle (ou reprend son code de base).
  const codes = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "samsung-codes.json"), "utf8")) as { codes: Record<string, string>; suffixes: string[] };
  let probed = 0;
  for (const [modelId, base] of Object.entries(codes.codes)) {
    if (filled.has(modelId)) continue;
    const model = db.prepare("SELECT name FROM models WHERE id=?").get(modelId) as { name: string } | undefined;
    if (!model) continue;
    if (db.prepare("SELECT 1 FROM media WHERE model_id=? AND provider='Icecat'").get(modelId)) continue;
    probed++;
    const want = normalize(model.name.replace(/^Samsung\s+/i, "").replace(/\+/g, " plus"));
    for (const sfx of codes.suffixes) {
      let r: Awaited<ReturnType<typeof fetchIcecat>>;
      try {
        r = await fetchIcecat({ mpn: base + sfx, brand: "Samsung" });
      } catch {
        continue;
      }
      await new Promise((res) => setTimeout(res, 150));
      if (!r.ok) continue;
      const title = normalize(r.product.GeneralInfo.Title.replace(/\+/g, " plus"));
      const compact = (x: string) => x.replace(/\s+/g, "");
      if (!compact(title).includes(compact(want)) && !compact(title).includes(compact(normalize(base)))) {
        stats.notes.push(`titre Icecat sans rapport pour ${modelId} (${base + sfx}) : ignoré`);
        break;
      }
      apply(base + sfx, { modelId, storageGb: 0, lookup: { mpn: base + sfx, brand: "Samsung" } }, r.product);
      break;
    }
  }
  // Variantes relevées par « npx tsx scripts/icecat.ts --variantes » (fichier versionné, sans appel réseau au build).
  const v = importIcecatVariants(db, stats, root);
  stats.notes.push(`${targets.size} codes interrogés, ${probed} modèles Samsung recherchés par code, ${filled.size} modèles enrichis ; ${v} identifiants de variantes relevés (icecat-variantes.json)`);
  for (const [reason, count] of reasons) stats.notes.push(`${count} × ${reason}`);
}

// ───────────────────────── Variantes Samsung (tous coloris) ─────────────────────────
/**
 * Chaque coloris et chaque capacité ont leur propre référence (SM-A566BZKAEUB, SM-A566BLBAEUB…) et leurs propres EAN.
 * Le relevé interroge Open Icecat pour chaque code de base × suffixe connu, une requête à la fois (Fair Use Policy :
 * pas de téléchargement massif), et ne retient une fiche que si :
 *  - la fiche porte exactement la référence interrogée ;
 *  - son titre nomme le modèle (ou reprend le code de base) ;
 *  - sa capacité de stockage est indiquée.
 * Le résultat est versionné (data/sources/icecat-variantes.json) : le build l'applique sans appel réseau.
 */
export interface IcecatVariant {
  mpn: string; model_id: string; icecat_id: number; title: string; gtins: string[];
  storage_gb: number; ram_gb: number | null; color: string | null; region: string | null; checked_at: string;
}
interface VariantFile { _about: string; checked_at: string | null; variants: IcecatVariant[]; ignored: { mpn: string; model_id: string; reason: string }[] }
const variantsPath = (root: string) => path.join(root, "data", "sources", "icecat-variantes.json");

export function loadIcecatVariants(root = process.cwd()): VariantFile {
  const f = variantsPath(root);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) as VariantFile : { _about: "", checked_at: null, variants: [], ignored: [] };
}

/** Applique les variantes versionnées : EAN et référence → modèle, capacité, RAM, couleur, marché. */
export function importIcecatVariants(db: DatabaseSync, stats: Stats, root = process.cwd()): number {
  ensureProductIds(db);
  const known = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((r) => r.id));
  let n = 0;
  for (const v of loadIcecatVariants(root).variants) {
    if (!known.has(v.model_id)) continue;
    const meta = { storage_gb: v.storage_gb, ram_gb: v.ram_gb, color: v.color, region: v.region };
    if (saveVariantId(db, "mpn", v.mpn, v.model_id, meta, stats)) n++;
    for (const g of v.gtins) if (saveVariantId(db, "gtin", g, v.model_id, meta, stats)) n++;
  }
  return n;
}

/** Vérifie qu'une fiche Icecat correspond exactement à la référence interrogée et au modèle attendu. */
export function checkVariant(p: IcecatProduct, mpn: string, modelName: string, base: string): { ok: true; variant: Omit<IcecatVariant, "model_id" | "checked_at"> } | { ok: false; reason: string } {
  if (p.GeneralInfo.BrandPartCode.toUpperCase() !== mpn.toUpperCase()) return { ok: false, reason: `fiche ${p.GeneralInfo.BrandPartCode} au lieu de ${mpn}` };
  const compact = (x: string) => normalize(x.replace(/\+/g, " plus ")).replace(/\s+/g, "");
  const want = compact(modelName.replace(/^Samsung\s+/i, ""));
  const title = compact(p.GeneralInfo.Title);
  if (!title.includes(want) && !title.includes(compact(base))) return { ok: false, reason: `titre « ${p.GeneralInfo.Title} » sans rapport avec ${modelName}` };
  const m = mapIcecat(p);
  if (!m.storageGb) return { ok: false, reason: "capacité de stockage absente de la fiche" };
  return { ok: true, variant: { mpn, icecat_id: p.GeneralInfo.IcecatId, title: p.GeneralInfo.Title, gtins: m.gtins, storage_gb: m.storageGb, ram_gb: m.ramGb, color: m.colorName ?? m.color, region: samsungRegion(mpn) } };
}

/** Codes de base à sonder : fichier samsung-codes.json + codes lus dans les offres Samsung relevées. */
export function samsungBases(db: DatabaseSync, root = process.cwd()): Map<string, string> {
  const codes = JSON.parse(fs.readFileSync(path.join(root, "data", "sources", "samsung-codes.json"), "utf8")) as { codes: Record<string, string> };
  ensureProductIds(db);
  const bases = new Map<string, string>(); // base → model_id
  for (const [id, base] of Object.entries(codes.codes)) bases.set(base.toUpperCase(), id);
  for (const r of db.prepare(`SELECT c.model_id, o.url FROM offers o JOIN configs c ON c.id=o.config_id WHERE o.source='samsung-fr'`).all() as { model_id: string; url: string }[]) {
    const b = samsungBase(samsungMpnFromUrl(r.url) ?? "");
    if (b && !bases.has(b)) bases.set(b, r.model_id);
  }
  for (const r of db.prepare("SELECT value, model_id FROM product_ids WHERE scheme='mpn' AND value LIKE 'SM-%'").all() as { value: string; model_id: string }[]) {
    const b = samsungBase(r.value);
    if (b && !bases.has(b)) bases.set(b, r.model_id);
  }
  return bases;
}

/** Relevé complet (commande locale, jamais au build) : tous les suffixes de chaque code de base. */
export async function probeSamsungVariants(db: DatabaseSync, root = process.cwd(), opts: { delayMs?: number; fetcher?: typeof fetchIcecat; log?: (s: string) => void } = {}) {
  const fetcher = opts.fetcher ?? fetchIcecat;
  const delay = opts.delayMs ?? 400;
  const log = opts.log ?? console.log;
  const codes = JSON.parse(fs.readFileSync(path.join(root, "data", "sources", "samsung-codes.json"), "utf8")) as { suffixes: string[] };
  const index = loadIndexMpns(root); // références de l'index Icecat, si l'index a été téléchargé (mot de passe requis)
  const variants: IcecatVariant[] = [];
  const ignored: VariantFile["ignored"] = [];
  let requests = 0;
  for (const [base, modelId] of samsungBases(db, root)) {
    const model = db.prepare("SELECT name FROM models WHERE id=?").get(modelId) as { name: string } | undefined;
    if (!model) continue;
    const mpns = [...new Set([...codes.suffixes.map((s) => base + s), ...index.filter((m) => samsungBase(m) === base)])];
    let found = 0;
    for (const mpn of mpns) {
      requests++;
      const r = await fetcher({ mpn, brand: "Samsung" }).catch((e: Error) => ({ ok: false as const, reason: e.message }));
      if (delay) await new Promise((res) => setTimeout(res, delay));
      if (!r.ok) continue;
      const c = checkVariant(r.product, mpn, model.name, base);
      if (!c.ok) { ignored.push({ mpn, model_id: modelId, reason: c.reason }); continue; }
      variants.push({ ...c.variant, model_id: modelId, checked_at: today() });
      found++;
    }
    log(`${base} (${modelId}) : ${found} variante(s) sur ${mpns.length} références essayées`);
  }
  variants.sort((a, b) => a.model_id.localeCompare(b.model_id) || a.mpn.localeCompare(b.mpn));
  const file: VariantFile = {
    _about: "Variantes Samsung relevées sur Open Icecat (une fiche par référence exacte : coloris, capacité, marché). Chaque entrée a été contrôlée : référence identique, titre du modèle, capacité indiquée. Appliquées à chaque build sans appel réseau. Régénérer : npx tsx scripts/icecat.ts --variantes",
    checked_at: today(), variants, ignored,
  };
  fs.writeFileSync(variantsPath(root), JSON.stringify(file, null, 2) + "\n");
  return { requests, variants: variants.length, ignored: ignored.length };
}

// ───────────────────────── Index Open Icecat (préparé, inactif sans mot de passe) ─────────────────────────
/**
 * L'index des fiches Open Icecat (files.index.csv.gz) liste chaque référence fabricant avec ses EAN. Il est protégé
 * par l'identifiant ET le mot de passe du compte (authentification HTTP Basic) : ICECAT_USERNAME + ICECAT_PASSWORD
 * dans .env.local. Sans mot de passe, rien n'est téléchargé. Le résultat filtré (références Samsung des codes de base
 * suivis) reste local (data/icecat-index/, non versionné) et sert seulement à compléter la liste des références sondées.
 */
export const ICECAT_INDEX_URL = process.env.ICECAT_INDEX_URL || "https://data.icecat.biz/export/freexml/FR/files.index.csv.gz";
const indexPath = (root: string) => path.join(root, "data", "icecat-index", "samsung-mpn.json");

export function loadIndexMpns(root = process.cwd()): string[] {
  const f = indexPath(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).mpns ?? []) as string[] : [];
}

/** Filtre les lignes de l'index (en-tête lu, séparateur tabulation, point-virgule ou virgule) sur des préfixes de références. */
export async function filterIndexLines(lines: AsyncIterable<string> | Iterable<string>, prefixes: string[]): Promise<{ mpn: string; eans: string[] }[]> {
  let head: string[] | null = null;
  let sep = "\t";
  const out: { mpn: string; eans: string[] }[] = [];
  const pre = prefixes.map((p) => p.toUpperCase());
  for await (const line of lines) {
    if (!line.trim()) continue;
    if (!head) {
      sep = line.includes("\t") ? "\t" : line.split(";").length > line.split(",").length ? ";" : ",";
      head = line.split(sep).map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());
      continue;
    }
    const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const get = (re: RegExp) => { const i = head!.findIndex((h) => re.test(h)); return i >= 0 ? cells[i] ?? "" : ""; };
    const mpn = get(/^(m_)?prod_id$/).toUpperCase();
    if (!mpn || !pre.some((p) => mpn.startsWith(p))) continue;
    out.push({ mpn, eans: get(/ean/).split(/[;,|\s]+/).map((e) => e.replace(/\D/g, "")).filter((e) => e.length >= 8) });
  }
  return out;
}

export async function downloadIcecatIndex(db: DatabaseSync, root = process.cwd()): Promise<string> {
  const user = process.env.ICECAT_USERNAME;
  const pass = process.env.ICECAT_PASSWORD;
  if (!user || !pass) return "index Icecat non téléchargé : ICECAT_USERNAME et ICECAT_PASSWORD requis dans .env.local";
  const res = await fetch(ICECAT_INDEX_URL, { headers: { Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` }, signal: AbortSignal.timeout(30 * 60_000) });
  if (!res.ok || !res.body) return `index Icecat refusé : HTTP ${res.status}`;
  const { Readable } = await import("node:stream");
  const readline = await import("node:readline");
  const zlib = await import("node:zlib");
  const stream = Readable.fromWeb(res.body as import("node:stream/web").ReadableStream).pipe(zlib.createGunzip());
  const rows = await filterIndexLines(readline.createInterface({ input: stream, crlfDelay: Infinity }), [...samsungBases(db, root).keys()]);
  fs.mkdirSync(path.dirname(indexPath(root)), { recursive: true });
  fs.writeFileSync(indexPath(root), JSON.stringify({ checked_at: today(), source: ICECAT_INDEX_URL, mpns: rows.map((r) => r.mpn), rows }, null, 2));
  return `${rows.length} références Samsung retenues dans l'index Icecat`;
}

if (/icecat\.ts$/.test(process.argv[1] ?? "")) {
  (async () => {
    try { process.loadEnvFile(".env.local"); } catch { /* fichier absent : compte public */ }
    const { openDb } = await import("../src/lib/db");
    const db = openDb();
    if (process.argv.includes("--index")) console.log(await downloadIcecatIndex(db));
    if (process.argv.includes("--variantes")) console.log(await probeSamsungVariants(db));
  })();
}
