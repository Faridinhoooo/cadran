/**
 * Règle de publication du catalogue : SMARTPHONES 5G PROPOSÉS EN FRANCE.
 *
 * Une fiche est publique si elle réunit deux preuves (éventuellement sur la même page) :
 *  1. la compatibilité 5G mobile de la variante exacte : rubrique réseau d'une fiche constructeur, ou fiche fabricant
 *     Open Icecat du code exact. Jamais déduite du nom, du Wi-Fi 5 GHz, du processeur ni d'une autre version régionale ;
 *  2. une preuve qu'elle a été proposée en France depuis le 1er janvier 2023 (neuf, reconditionné ou occasion) :
 *     boutique officielle, site officiel France du constructeur, opérateur, enseigne, reconditionneur, contrôle ANFR
 *     (prélèvement sur le marché français), annonce de place de marché (qualifiée comme telle, jamais « distribution
 *     officielle »). Une page technique en français ne suffit pas seule.
 *
 * La date de sortie du modèle et la date de la preuve française sont distinctes. Une fiche sans preuve complète reste
 * dans l'audit (table catalog_audit) avec la preuve manquante ; une fiche exclusivement 4G sort du catalogue public.
 * Les preuves vérifiées à la main vivent dans data/sources/catalog-proofs.json : elles survivent à chaque reconstruction.
 * Si une source officielle est indisponible le jour du build, la dernière preuve valide déjà établie
 * (data/sources/preuves-acquises.json, scripts/last-valid.ts) remplace la preuve manquante, jamais une preuve contraire.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { KEPT, readAcquiredProofs, type AcquiredProof } from "./last-valid";

export const FR_SINCE = "2023-01-01";

export interface Proof { value?: boolean; url: string; source?: string; checked?: string; code?: string; kind?: string; date?: string }
export interface ProofFile {
  models: Record<string, { net5g?: Proof; france?: Proof; code?: string; decision?: "doublon" | "hors_perimetre"; duplicateOf?: string; note?: string; officialName?: string }>;
}

const OFFICIAL_STORES: Record<string, string> = {
  "apple-store-fr": "boutique officielle (Apple Store France)",
  "apple-refurb-fr": "boutique officielle (Apple, reconditionné)",
  "samsung-fr": "boutique officielle (Samsung France)",
  "xiaomi-fr": "boutique officielle (Xiaomi France)",
  "google-store-fr": "boutique officielle (Google Store France)",
};

/** Type de preuve française déduit du texte de provenance enregistré par l'import ; null = pas une preuve suffisante. */
export function classifyFrance(src: string): { kind: string; url: string | null; date: string | null } | null {
  const url = src.match(/https?:\/\/\S+?(?=[)\s]|$)/)?.[0] ?? null;
  const date = src.match(/relevé du (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
  if (/^Vendu par /.test(src)) return { kind: "boutique officielle", url, date };
  if (/^Page produit Xiaomi France/.test(src)) return { kind: "site officiel France (boutique Xiaomi)", url, date };
  if (/^Page officielle (OPPO|HONOR) France|^Boutique officielle realme France|^Catalogue constructeur France/i.test(src)) return { kind: "site officiel France", url, date };
  if (/^Prélèvement ANFR/.test(src)) return { kind: "contrôle ANFR (prélevé sur le marché français)", url, date };
  if (/^Distribution française documentée|^Offre ou lancement en France publié|^Commercialisation en France mentionnée/.test(src)) return { kind: "annonce de commercialisation en France", url, date };
  if (/^Fiche distributeur en France/.test(src)) return { kind: "enseigne française", url, date };
  return null; // pages techniques seules, comparateurs, listes éditoriales : insuffisant
}

export function readProofs(root = process.cwd()): ProofFile {
  const f = path.join(root, "data", "sources", "catalog-proofs.json");
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : { models: {} };
}

export function auditCatalog(db: DatabaseSync, stats: { updated: number; notes: string[] }, acquired: Record<string, AcquiredProof> = readAcquiredProofs()) {
  const proofs = readProofs().models;
  let kept = 0;
  db.exec(`CREATE TABLE IF NOT EXISTS catalog_audit (
    model_id TEXT PRIMARY KEY, decision TEXT NOT NULL, public INTEGER NOT NULL, reason TEXT,
    net5g TEXT, net5g_url TEXT, net5g_source TEXT, net5g_checked TEXT,
    fr_kind TEXT, fr_url TEXT, fr_date TEXT, model_code TEXT, missing TEXT, updated_at TEXT NOT NULL)`);
  const models = db.prepare("SELECT id, name, fr_status, COALESCE(fr_source,'') fr_source FROM models WHERE is_test=0").all() as { id: string; name: string; fr_status: string; fr_source: string }[];
  const spec5g = db.prepare("SELECT value, level, source_name, source_url, checked_at FROM specs WHERE model_id=? AND key='five_g' AND kind='annonce'");
  const storeOffer = db.prepare(`SELECT o.source, o.url, COALESCE(o.first_seen_at, o.checked_at) d FROM offers o JOIN configs c ON c.id=o.config_id
    WHERE c.model_id=? AND o.is_test=0 AND o.is_demo=0 AND COALESCE(o.first_seen_at, o.checked_at) >= ? ORDER BY d LIMIT 1`);
  const code = db.prepare("SELECT value FROM product_ids WHERE model_id=? AND scheme='mpn' ORDER BY value LIMIT 1");
  const put = db.prepare(`INSERT INTO catalog_audit (model_id, decision, public, reason, net5g, net5g_url, net5g_source, net5g_checked, fr_kind, fr_url, fr_date, model_code, missing, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(model_id) DO UPDATE SET decision=excluded.decision, public=excluded.public, reason=excluded.reason,
    net5g=excluded.net5g, net5g_url=excluded.net5g_url, net5g_source=excluded.net5g_source, net5g_checked=excluded.net5g_checked, fr_kind=excluded.fr_kind,
    fr_url=excluded.fr_url, fr_date=excluded.fr_date, model_code=excluded.model_code, missing=excluded.missing, updated_at=excluded.updated_at`);
  const now = new Date().toISOString();
  db.exec("DELETE FROM catalog_audit WHERE model_id NOT IN (SELECT id FROM models)");
  const tally: Record<string, number> = {};

  for (const m of models) {
    const manual = proofs[m.id] ?? {};
    // ── 5G : preuve vérifiée à la main, sinon fiche constructeur ou Icecat (code exact). Une saisie éditoriale ne suffit pas.
    let g: { v: "oui" | "non" | "inconnu"; url: string | null; src: string | null; checked: string | null } = { v: "inconnu", url: null, src: null, checked: null };
    if (manual.net5g) g = { v: manual.net5g.value === false ? "non" : "oui", url: manual.net5g.url, src: manual.net5g.source ?? "Vérification manuelle", checked: manual.net5g.checked ?? null };
    else {
      const s = spec5g.get(m.id) as { value: string; level: string; source_name: string; source_url: string | null; checked_at: string | null } | undefined;
      if (s && s.source_url && (s.level === "officiel" || s.level === "autorise"))
        g = { v: JSON.parse(s.value) === true ? "oui" : "non", url: s.source_url, src: s.source_name, checked: s.checked_at };
    }
    // ── France : preuve vérifiée à la main, sinon boutique officielle relevée depuis 2023, sinon provenance de l'import.
    let fr: { kind: string; url: string | null; date: string | null } | null = null;
    if (manual.france) fr = { kind: manual.france.kind ?? "preuve vérifiée", url: manual.france.url, date: manual.france.date ?? manual.france.checked ?? null };
    if (!fr) {
      const o = storeOffer.get(m.id, FR_SINCE) as { source: string; url: string; d: string } | undefined;
      if (o && OFFICIAL_STORES[o.source]) fr = { kind: OFFICIAL_STORES[o.source], url: o.url, date: o.d.slice(0, 10) };
    }
    if (!fr && m.fr_status === "confirme") fr = classifyFrance(m.fr_source);
    if (fr && !fr.url) fr = null; // une preuve sans lien n'est pas traçable
    // ── Source indisponible aujourd'hui : dernière preuve valide déjà établie (jamais contre une preuve du jour).
    const a = acquired[m.id];
    if (g.v === "inconnu" && a?.net5g) { g = { v: "oui", url: a.net5g.url, src: `${a.net5g.source ?? "source officielle"} (${KEPT}, vue le ${a.vu_le})`, checked: a.net5g.checked }; kept++; }
    if (!fr && a?.france) { fr = { kind: `${a.france.kind} (${KEPT}, vue le ${a.vu_le})`, url: a.france.url, date: a.france.date }; kept++; }

    const missing = [g.v === "inconnu" ? "preuve 5G de la variante" : null, fr ? null : "preuve de présence en France depuis 2023"].filter(Boolean) as string[];
    let decision: string, reason: string;
    if (manual.decision === "doublon") { decision = "doublon"; reason = `Doublon de ${manual.duplicateOf ?? "une autre fiche"}${manual.note ? ` : ${manual.note}` : ""}`; }
    else if (manual.decision === "hors_perimetre") { decision = "hors périmètre"; reason = manual.note ?? "Hors périmètre"; }
    else if (g.v === "non") { decision = "4G uniquement"; reason = "La fiche réseau de la variante ne mentionne aucune bande 5G"; }
    else if (!missing.length) { decision = "publiée"; reason = "Variante 5G établie et présence en France documentée"; }
    else { decision = "preuve manquante"; reason = `Manque : ${missing.join(" ; ")}`; }
    tally[decision] = (tally[decision] ?? 0) + 1;
    put.run(m.id, decision, decision === "publiée" ? 1 : 0, reason, g.v, g.url, g.src, g.checked, fr?.kind ?? null, fr?.url ?? null, fr?.date ?? null,
      manual.code ?? manual.net5g?.code ?? (code.get(m.id) as { value: string } | undefined)?.value ?? null, missing.join(" ; ") || null, now);
    stats.updated++;
  }
  stats.notes.push(Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(", "));
  if (kept) stats.notes.push(`${kept} preuve(s) reprise(s) du dernier relevé valide (source indisponible)`);
}
