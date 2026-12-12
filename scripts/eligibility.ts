/**
 * Règle de publication PRÉPARÉE (non appliquée tant que catalog-policy.json garde publicationRule = « actuelle ») :
 *  1. compatibilité 5G de la variante exacte (même preuve que la règle actuelle, table catalog_audit) ;
 *  2. commercialisation en France prouvée, SANS la borne « depuis le 1er janvier 2023 » ;
 *  3. au moins 24 mois de correctifs de sécurité restants, recalculés à la date du jour.
 *
 * Échéance retenue, par ordre de priorité (jamais inventée) :
 *  - table support, niveau officiel ou autorisé ;
 *  - relevé de niveau A de data/sources/support-releves.json (source officielle UE/France du modèle exact) ;
 *  - durée UE déclarée (EPREL, règlement 2023/1670) : borne basse légale = 20-06-2025 + N ans (le modèle est sur le
 *    marché à cette date, donc ses correctifs durent au moins jusque-là) ;
 *  - relevé de niveau B (officiel hors UE ou engagement mondial) : information seulement, jamais suffisant pour publier.
 *
 * Une durée garantie est un MINIMUM, jamais une date de fin : elle rend éligible si elle laisse au moins 24 mois ;
 * si elle n'en laisse pas assez, ou si elle est échue, le modèle est « en attente de vérification » (le fabricant
 * peut prolonger le suivi), jamais « fin de support ». Seule une fin confirmée par la source (security_end_confirmed)
 * à moins de 24 mois exclut. Sans échéance : « en attente de vérification ».
 *
 * Écrit la table catalog_eligibility (décision, échéance, date limite de publication = échéance − 24 mois) ;
 * ne touche ni à catalog_audit, ni à la table support, ni aux statuts de publication.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { classifyFrance, readProofs } from "./audit";
import { eprelSecurityLowerBound } from "../src/lib/validation";
import { patchValidUntil, readOngoingPatches, type OngoingPatch } from "../src/lib/ongoing-patches";

/** Lecture des listes officielles « correctifs en cours » (réexportée pour l'import eBay). */
export const readPatchProofs = readOngoingPatches;

export type Tier = "A" | "B" | "R" | "C";
export interface SupportReleve { id: string; tier: Tier; fin: string | null; type: string; source: string; url: string; nature?: string; preuve?: string; note?: string | null;
  /** Relevé UE retenu de préférence à l'échéance officielle d'un autre périmètre présente dans la table support (ex. PSTI britannique). */
  prioritaire?: boolean }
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

export type SupportStatus = "minimum garanti ≥ 24 mois" | "correctifs en cours, sans date de fin" | "minimum garanti < 24 mois" | "minimum garanti échu" | "fin confirmée < 24 mois" | "aucune échéance" | "non examiné";

export interface EligibilityInput {
  net5g: "oui" | "non" | "inconnu" | null;
  manualDecision?: "doublon" | "hors_perimetre";
  france: { kind: string; url: string | null; date: string | null } | null;
  /** Échéance de la table support ou d'un relevé A ; confirmed = fin annoncée comme définitive par la source. */
  support: { end: string; kind: string; source: string | null; url: string | null; confirmed?: boolean } | null;
  /** Minimum de niveau B : information seulement. */
  minimumB: { end: string; source: string; url: string } | null;
  /** Borne basse légale UE (EPREL). */
  eprelBound: string | null;
  /**
   * Correctifs en cours (fabricant sans date de fin publiée, ex. Apple) : dernière mise à jour de sécurité officielle
   * qui couvre le modèle. Rend publiable tant qu'elle date de moins de maxAgeDays jours ; aucune échéance n'en est déduite.
   */
  patch?: OngoingPatch | null;
  /**
   * Fabricant dont la date de fin officielle est fiable et publiée (Google Pixel) : publiable jusqu'à cette date même
   * s'il reste moins de 24 mois (publication arrêtée à l'échéance).
   */
  shortOfficialOk?: boolean;
}

/** endKind / endSource / endUrl : nature et source de l'échéance retenue (celle qui décide), pour l'afficher telle quelle. */
export interface EligibilityResult { decision: Eligibility; supportStatus: SupportStatus; reason: string; end: string | null; monthsLeft: number | null; until: string | null; endKind?: string | null; endSource?: string | null; endUrl?: string | null }

/**
 * Décision pure, testable : aucune lecture de base. require5g = false : règle « france_support24 » (4G acceptée, la 5G
 * devient une préférence de l'utilisateur) ; les autres conditions sont identiques.
 */
export function decideEligibility(i: EligibilityInput, today: string, require5g = true): EligibilityResult {
  const none = { end: null, monthsLeft: null, until: null, supportStatus: "non examiné" as SupportStatus };
  if (i.manualDecision) return { decision: "exclu", reason: i.manualDecision === "doublon" ? "doublon" : "hors périmètre", ...none };
  if (require5g && i.net5g === "non") return { decision: "exclu", reason: "4G uniquement", ...none };
  if (require5g && i.net5g !== "oui") return { decision: "indéterminé", reason: "preuve 5G manquante", ...none };
  if (!i.france?.url) return { decision: "indéterminé", reason: "preuve de commercialisation en France manquante", ...none };

  // Échéances candidates, de la plus fiable à la moins fiable ; la première qui laisse 24 mois rend éligible.
  const firm: { end: string; kind: string; confirmed: boolean; source: string | null; url: string | null }[] = [];
  if (i.support) firm.push({ end: i.support.end, kind: i.support.kind, confirmed: !!i.support.confirmed, source: i.support.source, url: i.support.url });
  if (i.eprelBound) firm.push({ end: i.eprelBound, kind: "borne basse légale UE (EPREL)", confirmed: false, source: "Fiche UE (EPREL) : durée de mises à jour déclarée", url: null });
  for (const c of firm) {
    const left = monthsBetween(today, c.end);
    if (left >= MIN_MONTHS) return { decision: "éligible", supportStatus: "minimum garanti ≥ 24 mois", reason: `au moins ${left} mois de correctifs restants (${c.kind}, ${c.end})`, end: c.end, monthsLeft: left, until: publishUntil(c.end), endKind: c.kind, endSource: c.source, endUrl: c.url };
  }
  // Correctifs en cours : seulement si aucune fin n'est confirmée par la source.
  if (i.patch && !firm.some((c) => c.confirmed)) {
    const age = Math.floor((Date.parse(today) - Date.parse(i.patch.date)) / 864e5);
    if (age >= 0 && age <= i.patch.maxAgeDays) {
      const until = patchValidUntil(i.patch);
      // Échéance officielle connue et encore à venir : elle reste affichée (borne basse), la liste ne fait que prolonger la publication.
      const known = firm.find((c) => !c.confirmed && monthsBetween(today, c.end) >= 1);
      if (known) {
        const left = monthsBetween(today, known.end);
        return { decision: "éligible", supportStatus: "minimum garanti < 24 mois", end: known.end, monthsLeft: left, until,
          reason: `${left} mois de correctifs garantis (${known.kind}, ${known.end}) et ${i.patch.label} (${i.patch.listRead ? "liste relue le " : ""}${i.patch.date}) ; preuve à renouveler avant le ${until}`,
          endKind: known.kind, endSource: known.source, endUrl: known.url };
      }
      return { decision: "éligible", supportStatus: "correctifs en cours, sans date de fin", end: null, monthsLeft: null, until,
        reason: `${i.patch.label} (${i.patch.listRead ? "liste relue le " : ""}${i.patch.date}) ; aucune date de fin publiée par le fabricant, preuve à renouveler avant le ${until}`,
        endKind: "correctifs en cours (sans date de fin)", endSource: `${i.patch.maker} — liste officielle des correctifs de sécurité`, endUrl: i.patch.url };
    }
  }
  // Date de fin officielle encore à venir, fabricant admis (Pixel) : publiable jusqu'à l'échéance, durée restante affichée.
  if (i.shortOfficialOk && i.support && !i.support.confirmed) {
    const left = monthsBetween(today, i.support.end);
    if (left >= 1) return { decision: "éligible", supportStatus: "minimum garanti < 24 mois", reason: `${left} mois de correctifs restants (${i.support.kind}, ${i.support.end}) : publié jusqu'à l'échéance officielle`,
      end: i.support.end, monthsLeft: left, until: i.support.end, endKind: i.support.kind, endSource: i.support.source, endUrl: i.support.url };
  }
  const best = firm[0] ?? (i.minimumB ? { end: i.minimumB.end, kind: `minimum hors UE ou mondial, ${i.minimumB.source}`, confirmed: false } : null);
  if (!best) return { decision: "en attente de vérification", reason: "aucune échéance officielle établie", ...none, supportStatus: "aucune échéance" };
  const left = monthsBetween(today, best.end);
  if (best.confirmed) return { decision: "exclu", supportStatus: "fin confirmée < 24 mois", reason: left < 0 ? `fin de support confirmée (${best.end})` : `fin de support confirmée dans ${left} mois (${best.end})`, end: best.end, monthsLeft: left, until: null };
  return {
    decision: "en attente de vérification", supportStatus: left < 0 ? "minimum garanti échu" : "minimum garanti < 24 mois",
    reason: left < 0 ? `minimum garanti échu (${best.kind}, ${best.end}) : fin non confirmée, suivi peut-être prolongé` : `minimum garanti de ${left} mois seulement (${best.kind}, ${best.end}) : ne démontre pas 24 mois`,
    end: best.end, monthsLeft: left, until: null,
  };
}

export function evaluateEligibility(db: DatabaseSync, today = new Date().toISOString().slice(0, 10), releves = readSupportReleves(), patches = readOngoingPatches()) {
  // Table dérivée, recalculée entièrement : recréée pour suivre les évolutions de colonnes.
  db.exec("DROP TABLE IF EXISTS catalog_eligibility");
  db.exec(`CREATE TABLE catalog_eligibility (
    model_id TEXT PRIMARY KEY, decision TEXT NOT NULL, support_status TEXT NOT NULL, reason TEXT NOT NULL, security_end TEXT, months_left INTEGER,
    publish_until TEXT, decision_4g TEXT NOT NULL, reason_4g TEXT NOT NULL, publish_until_4g TEXT, france_kind TEXT, france_url TEXT, support_source TEXT, support_url TEXT, computed_on TEXT NOT NULL,
    end_4g TEXT, end_kind_4g TEXT, end_source_4g TEXT, end_url_4g TEXT)`);
  const proofs = readProofs().models;
  const byId = new Map<string, SupportReleve[]>();
  for (const r of releves) byId.set(r.id, [...(byId.get(r.id) ?? []), r]);
  const models = db.prepare(`SELECT m.id, m.brand_id, m.fr_status, COALESCE(m.fr_source,'') fr_source, a.net5g, a.fr_kind, a.fr_url, a.fr_date FROM models m
    LEFT JOIN catalog_audit a ON a.model_id=m.id WHERE m.is_test=0`).all() as { id: string; brand_id: string; fr_status: string; fr_source: string; net5g: string | null; fr_kind: string | null; fr_url: string | null; fr_date: string | null }[];
  const sup = db.prepare("SELECT level, security_end, security_end_confirmed, source_name, source_url FROM support WHERE model_id=?");
  const eu = db.prepare("SELECT value, level FROM specs WHERE model_id=? AND key='eu_update_years' AND kind='annonce'");
  const anyOffer = db.prepare(`SELECT o.source, o.url, COALESCE(o.first_seen_at,o.checked_at) d FROM offers o JOIN configs c ON c.id=o.config_id
    WHERE c.model_id=? AND o.is_test=0 AND o.is_demo=0 ORDER BY d`);
  const put = db.prepare(`INSERT INTO catalog_eligibility (model_id, decision, support_status, reason, security_end, months_left, publish_until, decision_4g, reason_4g, publish_until_4g, france_kind, france_url, support_source, support_url, computed_on, end_4g, end_kind_4g, end_source_4g, end_url_4g)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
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
    if (!france && m.fr_url) france = { kind: m.fr_kind ?? "preuve retenue par l'audit", url: m.fr_url, date: m.fr_date };
    if (france && !france.url) france = null;

    const s = sup.get(m.id) as { level: string | null; security_end: string | null; security_end_confirmed: number; source_name: string | null; source_url: string | null } | undefined;
    const rs = byId.get(m.id) ?? [];
    const a = rs.find((r) => r.tier === "A" && r.fin);
    const b = rs.find((r) => r.tier === "B" && r.fin);
    let support: EligibilityInput["support"] = null;
    if (a?.prioritaire) support = { end: a.fin!, kind: `minimum officiel (${a.type})`, source: a.source, url: a.url };
    else if (s && (s.level === "officiel" || s.level === "autorise") && s.security_end)
      support = { end: s.security_end, kind: s.security_end_confirmed ? "fin confirmée" : "minimum officiel", source: s.source_name, url: s.source_url, confirmed: !!s.security_end_confirmed };
    else if (a) support = { end: a.fin!, kind: `minimum officiel (${a.type})`, source: a.source, url: a.url };
    const e = eu.get(m.id) as { value: string; level: string } | undefined;
    const years = e && (e.level === "officiel" || e.level === "autorise") ? Number(JSON.parse(e.value)) : 0;
    const input: EligibilityInput = {
      net5g: (m.net5g as EligibilityInput["net5g"]) ?? null, manualDecision: manual.decision, france, support,
      minimumB: b ? { end: b.fin!, source: b.type, url: b.url } : null,
      eprelBound: years > 0 ? eprelSecurityLowerBound(years) : null,
      patch: patches.get(m.id) ?? null,
      shortOfficialOk: m.brand_id === "google" && !!s && s.level === "officiel",
    };
    const d = decideEligibility(input, today);
    const d4 = decideEligibility(input, today, false);
    tally[d.decision] = (tally[d.decision] ?? 0) + 1;
    tally[`4G acceptée : ${d4.decision}`] = (tally[`4G acceptée : ${d4.decision}`] ?? 0) + 1;
    const src = support ?? (b ? { source: `${b.type} : ${b.source}`, url: b.url } : null);
    put.run(m.id, d.decision, d.supportStatus, d.reason, d.end, d.monthsLeft, d.until, d4.decision, d4.reason, d4.until, france?.kind ?? null, france?.url ?? null, src?.source ?? null, src?.url ?? null, today,
      d4.decision === "éligible" ? d4.end : null, d4.decision === "éligible" ? d4.endKind ?? null : null, d4.decision === "éligible" ? d4.endSource ?? null : null, d4.decision === "éligible" ? d4.endUrl ?? null : null);
  }
  return tally;
}
