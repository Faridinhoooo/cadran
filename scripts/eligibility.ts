/**
 * Règle de publication PRÉPARÉE (non appliquée tant que catalog-policy.json garde publicationRule = « actuelle ») :
 *  1. compatibilité 5G de la variante exacte (même preuve que la règle actuelle, table catalog_audit) ;
 *  2. commercialisation en France prouvée, SANS la borne « depuis le 1er janvier 2023 » ;
 *  3. au moins 24 mois de correctifs de sécurité restants, recalculés à la date du jour.
 *
 * Échéance retenue, par ordre de priorité (jamais inventée) :
 *  - table support, niveau officiel ou autorisé ;
 *  - relevé de niveau A de data/sources/support-releves.json (source officielle UE/France du modèle exact) ;
 *  - relevé de niveau B : uniquement pour EXCLURE quand son minimum laisse moins de 24 mois ;
 *  - durée UE déclarée (EPREL, règlement 2023/1670) : borne basse légale = 20-06-2025 + N ans (le modèle est sur le
 *    marché à cette date, donc ses correctifs durent au moins jusque-là). Rend éligible si elle laisse ≥ 24 mois ;
 *    en dessous, elle ne prouve pas une fin proche → « en attente ».
 * Sans échéance : « en attente de vérification ». Les dates sont des minimums, jamais des fins définitives.
 *
 * Écrit la table catalog_eligibility (décision, échéance, date limite de publication = échéance − 24 mois) ;
 * ne touche ni à catalog_audit, ni à la table support, ni aux statuts de publication.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { classifyFrance, readProofs } from "./audit";
import { eprelSecurityLowerBound } from "../src/lib/validation";

export type Tier = "A" | "B" | "R" | "C";
export interface SupportReleve { id: string; tier: Tier; fin: string | null; type: string; source: string; url: string; nature?: string; preuve?: string; note?: string | null }
export type Eligibility = "éligible" | "en attente de vérification" | "exclu" | "indéterminé";

const OFFICIAL_STORES: Record<string, string> = {
  "apple-store-fr": "boutique officielle (Apple Store France)",
  "apple-refurb-fr": "boutique officielle (Apple, reconditionné)",
  "samsung-fr": "boutique officielle (Samsung France)",
  "xiaomi-fr": "boutique officielle (Xiaomi France)",
  "google-store-fr": "boutique officielle (Google Store France)",
};
export const MIN_MONTHS = 24;

export function readSupportReleves(root = process.cwd()): SupportReleve[] {
  const f = path.join(root, "data", "sources", "support-releves.json");
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).releves as SupportReleve[]) : [];
}

/** Mois entiers entre deux dates AAAA[-MM[-JJ]] (négatif si « to » est passé). */
export function monthsBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + ((m2 || 1) - (m1 || 1)) - ((d2 || 1) < (d1 || 1) ? 1 : 0);
}

/** Date limite de publication : échéance moins 24 mois (même précision que l'échéance). */
export function publishUntil(end: string): string {
  const [y, m, d] = end.split("-");
  return `${Number(y) - MIN_MONTHS / 12}${m ? "-" + m : "-01"}${d ? "-" + d : "-01"}`;
}

export interface EligibilityInput {
  net5g: "oui" | "non" | "inconnu" | null;
  manualDecision?: "doublon" | "hors_perimetre";
  france: { kind: string; url: string | null; date: string | null } | null;
  support: { end: string; kind: string; source: string | null; url: string | null } | null;
  /** Minimum de niveau B (exclusion seulement). */
  minimumB: { end: string; source: string; url: string } | null;
  /** Durée UE déclarée sans date de mise sur le marché : borne légale seulement. */
  eprelBound: string | null;
}

/** Décision pure, testable : aucune lecture de base. */
export function decideEligibility(i: EligibilityInput, today: string): { decision: Eligibility; reason: string; end: string | null; monthsLeft: number | null; until: string | null } {
  const none = { end: null, monthsLeft: null, until: null };
  if (i.manualDecision) return { decision: "exclu", reason: i.manualDecision === "doublon" ? "doublon" : "hors périmètre", ...none };
  if (i.net5g === "non") return { decision: "exclu", reason: "4G uniquement", ...none };
  if (i.net5g !== "oui") return { decision: "indéterminé", reason: "preuve 5G manquante", ...none };
  if (!i.france?.url) return { decision: "indéterminé", reason: "preuve de commercialisation en France manquante", ...none };
  if (i.support) {
    const left = monthsBetween(today, i.support.end);
    if (left >= MIN_MONTHS) return { decision: "éligible", reason: `${left} mois de correctifs restants (${i.support.kind}, ${i.support.end})`, end: i.support.end, monthsLeft: left, until: publishUntil(i.support.end) };
    return { decision: "exclu", reason: left < 0 ? `correctifs terminés (${i.support.end})` : `${left} mois de correctifs restants seulement (${i.support.kind}, ${i.support.end})`, end: i.support.end, monthsLeft: left, until: null };
  }
  if (i.minimumB) {
    const left = monthsBetween(today, i.minimumB.end);
    if (left < MIN_MONTHS) return { decision: "exclu", reason: `minimum officiel hors UE ou mondial : ${left < 0 ? "échu" : `${left} mois`} (${i.minimumB.end}, ${i.minimumB.source})`, end: i.minimumB.end, monthsLeft: left, until: null };
  }
  if (i.eprelBound) {
    const left = monthsBetween(today, i.eprelBound);
    if (left >= MIN_MONTHS) return { decision: "éligible", reason: `${left} mois de correctifs restants (borne basse légale UE, EPREL, ${i.eprelBound})`, end: i.eprelBound, monthsLeft: left, until: publishUntil(i.eprelBound) };
    return { decision: "en attente de vérification", reason: `borne légale UE seulement (${i.eprelBound}) : moins de 24 mois, pas une date de fin`, ...none };
  }
  return { decision: "en attente de vérification", reason: "aucune échéance officielle établie", ...none };
}

export function evaluateEligibility(db: DatabaseSync, today = new Date().toISOString().slice(0, 10), releves = readSupportReleves()) {
  db.exec(`CREATE TABLE IF NOT EXISTS catalog_eligibility (
    model_id TEXT PRIMARY KEY, decision TEXT NOT NULL, reason TEXT NOT NULL, security_end TEXT, months_left INTEGER,
    publish_until TEXT, france_kind TEXT, france_url TEXT, support_source TEXT, support_url TEXT, computed_on TEXT NOT NULL)`);
  db.exec("DELETE FROM catalog_eligibility");
  const proofs = readProofs().models;
  const byId = new Map<string, SupportReleve[]>();
  for (const r of releves) byId.set(r.id, [...(byId.get(r.id) ?? []), r]);
  const models = db.prepare(`SELECT m.id, m.fr_status, COALESCE(m.fr_source,'') fr_source, a.net5g FROM models m
    LEFT JOIN catalog_audit a ON a.model_id=m.id WHERE m.is_test=0`).all() as { id: string; fr_status: string; fr_source: string; net5g: string | null }[];
  const sup = db.prepare("SELECT level, security_end, security_end_confirmed, source_name, source_url FROM support WHERE model_id=?");
  const eu = db.prepare("SELECT value, level FROM specs WHERE model_id=? AND key='eu_update_years' AND kind='annonce'");
  const anyOffer = db.prepare(`SELECT o.source, o.url, COALESCE(o.first_seen_at,o.checked_at) d FROM offers o JOIN configs c ON c.id=o.config_id
    WHERE c.model_id=? AND o.is_test=0 AND o.is_demo=0 ORDER BY d`);
  const put = db.prepare(`INSERT INTO catalog_eligibility (model_id, decision, reason, security_end, months_left, publish_until, france_kind, france_url, support_source, support_url, computed_on)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const tally: Record<string, number> = {};
  for (const m of models) {
    const manual = proofs[m.id] ?? {};
    let france: EligibilityInput["france"] = null;
    if (manual.france) france = { kind: manual.france.kind ?? "preuve vérifiée", url: manual.france.url, date: manual.france.date ?? manual.france.checked ?? null };
    if (!france) {
      const o = (anyOffer.all(m.id) as { source: string; url: string; d: string }[]).find((x) => OFFICIAL_STORES[x.source]);
      if (o) france = { kind: OFFICIAL_STORES[o.source], url: o.url, date: String(o.d).slice(0, 10) };
    }
    if (!france && m.fr_status === "confirme") france = classifyFrance(m.fr_source);
    if (france && !france.url) france = null;

    const s = sup.get(m.id) as { level: string | null; security_end: string | null; security_end_confirmed: number; source_name: string | null; source_url: string | null } | undefined;
    const rs = byId.get(m.id) ?? [];
    const a = rs.find((r) => r.tier === "A" && r.fin);
    const b = rs.find((r) => r.tier === "B" && r.fin);
    let support: EligibilityInput["support"] = null;
    if (s && (s.level === "officiel" || s.level === "autorise") && s.security_end)
      support = { end: s.security_end, kind: s.security_end_confirmed ? "échéance confirmée" : "échéance minimale officielle", source: s.source_name, url: s.source_url };
    else if (a) support = { end: a.fin!, kind: `minimum officiel (${a.type})`, source: a.source, url: a.url };
    const e = eu.get(m.id) as { value: string; level: string } | undefined;
    const years = e && (e.level === "officiel" || e.level === "autorise") ? Number(JSON.parse(e.value)) : 0;
    const d = decideEligibility({
      net5g: (m.net5g as EligibilityInput["net5g"]) ?? null, manualDecision: manual.decision, france, support,
      minimumB: b ? { end: b.fin!, source: b.type, url: b.url } : null,
      eprelBound: years > 0 ? eprelSecurityLowerBound(years) : null,
    }, today);
    tally[d.decision] = (tally[d.decision] ?? 0) + 1;
    const src = support ?? (d.decision === "exclu" && b ? { source: `${b.type} : ${b.source}`, url: b.url } : null);
    put.run(m.id, d.decision, d.reason, d.end, d.monthsLeft, d.until, france?.kind ?? null, france?.url ?? null, src?.source ?? null, src?.url ?? null, today);
  }
  return tally;
}
