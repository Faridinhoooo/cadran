/**
 * Dernières données valides des sources officielles, pour qu'un échec temporaire (page modifiée, site injoignable,
 * blocage passager) ne fasse jamais disparaître un smartphone déjà vérifié.
 *
 * La base est reconstruite de zéro à chaque build Vercel : « conserver les données précédentes » n'est possible que si
 * elles sont versionnées. Deux mécanismes, tous deux en ajout seulement (jamais de suppression, jamais d'écrasement
 * d'une donnée fraîche) :
 *  1. relevés des boutiques officielles (data/sources/releves-boutiques/<source>.json) : enregistrés après chaque
 *     relevé RÉUSSI ; rejoués si le relevé échoue. Les offres rejouées gardent la date de leur relevé et sont marquées
 *     indisponibles : elles prouvent la vente en France et donnent l'adresse des fiches officielles, mais aucun prix
 *     n'est affiché (une offre fiable doit avoir été relevée il y a moins de 3 jours).
 *  2. preuves acquises de l'audit (data/sources/preuves-acquises.json) : 5G et vente en France déjà établies sur une
 *     source officielle. Ce sont des faits durables (la compatibilité 5G d'une variante ne change pas, une vente passée
 *     reste une vente) : ils ne servent que si la preuve manque dans le relevé du jour. Une preuve contraire du jour
 *     (« 4G uniquement ») ou une décision manuelle (catalog-proofs.json) l'emporte toujours.
 * Les fichiers sont mis à jour par les imports locaux (jamais sur Vercel) et doivent être commités pour protéger la
 * production.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

/** Sources de boutiques officielles protégées. */
export const PROTECTED_OFFER_SOURCES = ["apple-store-fr", "apple-refurb-fr", "samsung-fr", "google-store-fr"] as const;

const dir = (root: string) => path.join(root, "data", "sources", "releves-boutiques");
const writable = (env: Record<string, string | undefined>) => env.VERCEL !== "1";

export interface OfferSnapshot<T> { source: string; releve_le: string; offres: T[] }

export function readOfferSnapshot<T>(source: string, root = process.cwd()): OfferSnapshot<T> | null {
  const f = path.join(dir(root), `${source}.json`);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as OfferSnapshot<T>) : null;
}

/** Enregistre le relevé réussi d'une boutique protégée (imports locaux seulement). */
export function writeOfferSnapshot<T>(source: string, offers: T[], date: string, root = process.cwd(), env: Record<string, string | undefined> = process.env): boolean {
  if (!writable(env) || !offers.length || !(PROTECTED_OFFER_SOURCES as readonly string[]).includes(source)) return false;
  fs.mkdirSync(dir(root), { recursive: true });
  fs.writeFileSync(path.join(dir(root), `${source}.json`), JSON.stringify({ source, releve_le: date, offres: offers }, null, 1) + "\n");
  return true;
}

// ───────────── Réponses brutes d'une source (inventaires) ─────────────

const rawDir = (root: string) => path.join(root, "data", "sources", "releves-sources");

/** Dernière réponse valide d'une source d'inventaire (ex. endoflife.date), enregistrée par les imports locaux. */
export function writeSourceSnapshot<T>(name: string, data: T, date: string, root = process.cwd(), env: Record<string, string | undefined> = process.env): boolean {
  if (!writable(env)) return false;
  fs.mkdirSync(rawDir(root), { recursive: true });
  fs.writeFileSync(path.join(rawDir(root), `${name}.json`), JSON.stringify({ source: name, releve_le: date, data }) + "\n");
  return true;
}

export function readSourceSnapshot<T>(name: string, root = process.cwd()): { releve_le: string; data: T } | null {
  const f = path.join(rawDir(root), `${name}.json`);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as { releve_le: string; data: T }) : null;
}

// ───────────── Fiches officielles lues sur les sites constructeurs (OPPO, realme) ─────────────

/**
 * Résultat de lecture des pages officielles, par modèle : enregistré après chaque lecture réussie (imports locaux),
 * repris si la page ne répond pas. Le contenu conservé est le résultat de la lecture (caractéristiques, capacités,
 * code réglementaire), jamais une valeur nouvelle.
 */
export function pageCache<T extends object>(name: string, today: string, root = process.cwd(), env: Record<string, string | undefined> = process.env) {
  const f = path.join(root, "data", "sources", "releves-pages", `${name}.json`);
  const data: Record<string, T & { releve_le: string }> = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")).pages : {};
  let dirty = false;
  return {
    keep(key: string, page: T) { if (!writable(env)) return; data[key] = { ...page, releve_le: today }; dirty = true; },
    get(key: string): (T & { releve_le: string }) | null { return data[key] ?? null; },
    save() {
      if (!dirty) return;
      fs.mkdirSync(path.dirname(f), { recursive: true });
      const pages = Object.fromEntries(Object.entries(data).sort(([a], [b]) => a.localeCompare(b)));
      fs.writeFileSync(f, JSON.stringify({ source: name, pages }, null, 1) + "\n");
    },
  };
}

// ───────────── Preuves acquises de l'audit ─────────────

export interface AcquiredProof {
  net5g?: { url: string; source: string | null; checked: string | null };
  france?: { kind: string; url: string; date: string | null };
  vu_le: string;
}
const proofFile = (root: string) => path.join(root, "data", "sources", "preuves-acquises.json");

export function readAcquiredProofs(root = process.cwd()): Record<string, AcquiredProof> {
  const f = proofFile(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).models as Record<string, AcquiredProof>) : {};
}

/**
 * Fusionne les preuves positives du dernier audit dans le fichier (ajout ou mise à jour, jamais de retrait).
 * Une preuve déjà conservée ne prend pas la valeur « dernière preuve valide » d'elle-même.
 */
export function mergeAcquiredProofs(db: DatabaseSync, date: string, root = process.cwd(), env: Record<string, string | undefined> = process.env): number {
  if (!writable(env)) return 0;
  const cur = readAcquiredProofs(root);
  const rows = db.prepare(`SELECT model_id, net5g, net5g_url, net5g_source, net5g_checked, fr_kind, fr_url, fr_date FROM catalog_audit`).all() as
    { model_id: string; net5g: string | null; net5g_url: string | null; net5g_source: string | null; net5g_checked: string | null; fr_kind: string | null; fr_url: string | null; fr_date: string | null }[];
  let n = 0;
  for (const r of rows) {
    const p: AcquiredProof = { ...(cur[r.model_id] ?? {}), vu_le: cur[r.model_id]?.vu_le ?? date };
    let changed = false;
    if (r.net5g === "oui" && r.net5g_url && !r.net5g_source?.includes(KEPT)) { p.net5g = { url: r.net5g_url, source: r.net5g_source, checked: r.net5g_checked }; changed = true; }
    if (r.fr_url && r.fr_kind && !r.fr_kind.includes(KEPT)) { p.france = { kind: r.fr_kind, url: r.fr_url, date: r.fr_date }; changed = true; }
    if (changed) { p.vu_le = date; cur[r.model_id] = p; n++; }
  }
  const sorted = Object.fromEntries(Object.entries(cur).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(proofFile(root), JSON.stringify({
    _about: "Preuves 5G et vente en France déjà établies sur une source officielle, conservées pour qu'un échec temporaire d'une source ne retire aucun smartphone vérifié (scripts/last-valid.ts). Ajout seulement, mis à jour par les imports locaux. Une preuve contraire du jour ou une décision manuelle l'emporte toujours.",
    models: sorted,
  }, null, 1) + "\n");
  return n;
}

/** Marqueur des preuves reprises du fichier (jamais réenregistrées comme preuves du jour). */
export const KEPT = "dernière preuve valide";

// ───────────── Échéances de correctifs officielles déjà établies ─────────────

/**
 * Échéance officielle (niveau officiel ou autorisé) déjà relevée pour un modèle. Reprise seulement si le relevé du jour
 * n'en donne aucune (page Pixel ou Open Icecat injoignable, par exemple) : une échéance officielle du jour l'emporte
 * toujours. Le texte d'origine (minimum garanti ou fin confirmée) est conservé tel quel : rien n'est déduit.
 */
export interface AcquiredSupport {
  security_end: string; security_end_precision: string | null; security_end_confirmed: number;
  source_name: string; source_url: string | null; level: string; checked_at: string | null; vu_le: string;
}
const supportFile = (root: string) => path.join(root, "data", "sources", "echeances-acquises.json");
const official = (level: string | null | undefined) => level === "officiel" || level === "autorise";

export function readAcquiredSupport(root = process.cwd()): Record<string, AcquiredSupport> {
  const f = supportFile(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).models as Record<string, AcquiredSupport>) : {};
}

/** Reprend les échéances conservées pour les modèles sans échéance officielle aujourd'hui. Renvoie les modèles repris. */
export function restoreAcquiredSupport(db: DatabaseSync, acquired: Record<string, AcquiredSupport> = readAcquiredSupport()): string[] {
  const exists = db.prepare("SELECT 1 FROM models WHERE id=?");
  const cur = db.prepare("SELECT level, security_end FROM support WHERE model_id=?");
  const up = db.prepare(`INSERT INTO support (model_id, security_end, security_end_precision, security_end_confirmed, source_name, source_url, checked_at, level)
    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(model_id) DO UPDATE SET security_end=excluded.security_end, security_end_precision=excluded.security_end_precision,
    security_end_confirmed=excluded.security_end_confirmed, source_name=excluded.source_name, source_url=excluded.source_url, checked_at=excluded.checked_at, level=excluded.level`);
  const done: string[] = [];
  for (const [id, s] of Object.entries(acquired)) {
    if (!exists.get(id)) continue;
    const c = cur.get(id) as { level: string | null; security_end: string | null } | undefined;
    if (c && official(c.level) && c.security_end) continue; // échéance officielle du jour : elle l'emporte
    up.run(id, s.security_end, s.security_end_precision, s.security_end_confirmed, `${s.source_name} (${KEPT}, vue le ${s.vu_le})`, s.source_url, s.checked_at, s.level);
    done.push(id);
  }
  return done;
}

/** Enregistre les échéances officielles du jour (ajout ou mise à jour, jamais de retrait ; imports locaux seulement). */
export function mergeAcquiredSupport(db: DatabaseSync, date: string, root = process.cwd(), env: Record<string, string | undefined> = process.env): number {
  if (!writable(env)) return 0;
  const cur = readAcquiredSupport(root);
  const rows = db.prepare(`SELECT model_id, security_end, security_end_precision, security_end_confirmed, source_name, source_url, level, checked_at
    FROM support WHERE level IN ('officiel','autorise') AND security_end IS NOT NULL`).all() as unknown as (Omit<AcquiredSupport, "vu_le"> & { model_id: string })[];
  let n = 0;
  for (const { model_id, ...r } of rows) {
    if (r.source_name.includes(KEPT)) continue;
    cur[model_id] = { ...r, vu_le: date };
    n++;
  }
  fs.mkdirSync(path.dirname(supportFile(root)), { recursive: true });
  fs.writeFileSync(supportFile(root), JSON.stringify({
    _about: "Échéances de correctifs officielles déjà relevées, reprises seulement si le relevé du jour n'en donne aucune (scripts/last-valid.ts). Ajout seulement, mis à jour par les imports locaux. Une échéance officielle du jour l'emporte toujours ; un minimum garanti reste un minimum.",
    models: Object.fromEntries(Object.entries(cur).sort(([a], [b]) => a.localeCompare(b))),
  }, null, 1) + "\n");
  return n;
}
