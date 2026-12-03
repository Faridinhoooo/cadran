/**
 * Propositions de rapprochement pour les lignes de flux dont l'EAN ou la référence sont inconnus du catalogue.
 *
 * Rien n'est jamais publié automatiquement : une proposition reste dans une file locale jusqu'à une validation
 * manuelle dans /admin/rapprochements (administration locale, introuvable en ligne). Seule une validation écrit
 * la correspondance identifiant → variante exacte dans data/sources/correspondances-flux.json (versionné, sans
 * aucune donnée marchande : ni prix, ni lien, ni texte du marchand). Au build suivant, la ligne du flux est
 * rattachée par cet identifiant, avec tous les contrôles habituels (capacité, état, EPREL).
 *
 * Conservation : data/flux-propositions/propositions.json, hors Git et hors Vercel (le disque d'un build Vercel
 * est effacé à chaque déploiement). Le dossier peut être déplacé avec FLUX_PROPOSITIONS_DIR. Une proposition
 * n'est jamais supprimée : une ligne disparue du flux garde sa date de dernière observation.
 *
 * Preuves utilisées (champs réellement présents dans le flux enrichi Awin) : marque, libellé, GTIN, MPN, capacité
 * (product_detail ou libellé), RAM si elle est indiquée, couleur, état, numéro d'enregistrement EPREL.
 * La RAM n'est exigée que si le modèle existe en plusieurs RAM pour la capacité trouvée.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { ensureProductIds, saveVariantId } from "./icecat";
import { eprelRegistrations, matchModel, type FeedRow, type ModelRef, type SetAside } from "./feeds";
import { normalize } from "../src/lib/text";

export type ProposalStatus = "a_valider" | "incomplet" | "valide" | "rejete";
export interface Proposal {
  key: string; // « gtin:… » ou « mpn:… »
  scheme: "gtin" | "mpn";
  value: string;
  status: ProposalStatus;
  candidate: { model_id: string; model_name: string; storage_gb: number; ram_gb: number | null } | null;
  evidence: string[];
  blockers: string[];
  observed: { brand: string | null; title: string; color: string | null; condition: string | null; storage_gb: number | null; ram_gb: number | null; eprel: string | null; ean: string | null; mpn: string | null };
  feeds: string[];
  first_seen: string;
  last_seen: string;
  seen_count: number;
  decided_at?: string;
  decision_note?: string;
}
export interface ProposalFile { _about: string; updated_at: string; proposals: Record<string, Proposal> }

export const proposalsDir = (root = process.cwd()) => process.env.FLUX_PROPOSITIONS_DIR?.trim() || path.join(root, "data", "flux-propositions");
const proposalsFile = (root = process.cwd()) => path.join(proposalsDir(root), "propositions.json");
const matchesFile = (root = process.cwd()) => path.join(root, "data", "sources", "correspondances-flux.json");

export function readProposals(root = process.cwd()): ProposalFile {
  const f = proposalsFile(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as ProposalFile) : { _about: ABOUT, updated_at: "", proposals: {} };
}
export function writeProposals(p: ProposalFile, root = process.cwd()) {
  fs.mkdirSync(proposalsDir(root), { recursive: true });
  const sorted = Object.fromEntries(Object.entries(p.proposals).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(proposalsFile(root), JSON.stringify({ ...p, _about: ABOUT, proposals: sorted }, null, 2) + "\n");
}
const ABOUT = "Propositions de rapprochement des lignes de flux marchands à identifiant inconnu. Fichier LOCAL (non versionné, non déployé). Aucune proposition n'est publiée sans validation manuelle dans /admin/rapprochements.";

/** Analyse une ligne : modèle, capacité, RAM candidates et motifs de blocage. Ne modifie rien. */
export function proposeMatch(db: DatabaseSync, r: FeedRow): Pick<Proposal, "candidate" | "evidence" | "blockers" | "status"> {
  const evidence: string[] = [];
  const blockers: string[] = [];
  const models = db.prepare("SELECT m.id, m.name, b.name brand FROM models m JOIN brands b ON b.id=m.brand_id WHERE m.is_test=0").all() as unknown as ModelRef[];
  const brandKnown = r.brand ? models.some((m) => normalize(m.brand) === normalize(r.brand!)) : false;
  if (!r.brand) blockers.push("marque absente du flux");
  else if (!brandKnown) blockers.push(`marque « ${r.brand} » absente du catalogue`);
  else evidence.push(`marque « ${r.brand} »`);

  // Modèle : par le libellé (nom le plus précis, sans suffixe orphelin), recoupé par le numéro EPREL s'il existe.
  const byName = brandKnown ? matchModel(r.name, r.brand, models) : null;
  const byEprel = r.eprel ? eprelRegistrations(db).get(r.eprel) ?? null : null;
  if (r.eprel && !byEprel) evidence.push(`numéro EPREL ${r.eprel} (non rattaché au catalogue)`);
  if (byName && byEprel && byName.id !== byEprel) blockers.push(`libellé (${byName.id}) et numéro EPREL ${r.eprel} (${byEprel}) divergent`);
  const modelId = byEprel ?? byName?.id ?? null;
  if (byName) evidence.push(`libellé reconnu : ${byName.name}`);
  if (byEprel) evidence.push(`numéro EPREL ${r.eprel} → ${byEprel}`);
  if (!modelId && brandKnown) blockers.push("modèle non reconnu dans le libellé");

  // Capacité : obligatoire et existante pour ce modèle.
  const configs = modelId ? (db.prepare("SELECT storage_gb, ram_gb FROM configs WHERE model_id=? AND storage_gb>0").all(modelId) as { storage_gb: number; ram_gb: number | null }[]) : [];
  const storage = r.storageGb ?? null;
  if (!storage) blockers.push("capacité de stockage absente du flux et du libellé");
  else if (modelId && configs.length && !configs.some((c) => c.storage_gb === storage)) blockers.push(`capacité ${storage} Go inconnue pour ce modèle (${[...new Set(configs.map((c) => c.storage_gb))].join(", ")} Go)`);
  else if (modelId && !configs.length) blockers.push("aucune capacité connue pour ce modèle");
  else evidence.push(`capacité ${storage} Go`);

  // RAM : exigée seulement si la capacité existe en plusieurs RAM ; jamais contradictoire.
  const rams = [...new Set(configs.filter((c) => c.storage_gb === storage).map((c) => c.ram_gb).filter((x): x is number => !!x))];
  let ram: number | null = null;
  if (r.ramGb) {
    if (rams.length && !rams.includes(r.ramGb)) blockers.push(`RAM ${r.ramGb} Go inconnue pour ${storage} Go (${rams.join(", ")} Go)`);
    else { ram = r.ramGb; evidence.push(`RAM ${r.ramGb} Go`); }
  } else if (rams.length > 1) blockers.push(`RAM non indiquée alors que ${storage} Go existe en ${rams.join(" et ")} Go`);
  else if (rams.length === 1) { ram = rams[0]; evidence.push(`RAM ${ram} Go (seule RAM connue pour cette capacité)`); }

  // Identifiant déjà rattaché ailleurs : jamais réattribué.
  ensureProductIds(db);
  for (const [scheme, value] of [["gtin", r.ean], ["mpn", r.mpn]] as const) {
    if (!value) continue;
    const prev = db.prepare("SELECT model_id, storage_gb FROM product_ids WHERE scheme=? AND value=?").get(scheme, value) as { model_id: string; storage_gb: number | null } | undefined;
    if (prev && (prev.model_id !== modelId || (prev.storage_gb && storage && prev.storage_gb !== storage)))
      blockers.push(`${scheme === "gtin" ? "EAN" : "référence"} ${value} déjà rattaché à ${prev.model_id} ${prev.storage_gb ?? "?"} Go`);
  }
  if (r.color) evidence.push(`couleur « ${r.color} »`);
  if (r.condition) evidence.push(`état « ${r.condition} » (propre à l'offre, jamais à l'identifiant)`);

  const name = modelId ? (db.prepare("SELECT name FROM models WHERE id=?").get(modelId) as { name: string } | undefined)?.name ?? modelId : null;
  const candidate = modelId && storage ? { model_id: modelId, model_name: name!, storage_gb: storage, ram_gb: ram } : null;
  return { candidate, evidence, blockers, status: blockers.length || !candidate ? "incomplet" : "a_valider" };
}

/**
 * Ajoute ou met à jour les propositions à partir des lignes mises de côté pour identifiant inconnu.
 * Une décision déjà prise (valide, rejete) n'est jamais remplacée.
 */
export function recordProposals(db: DatabaseSync, feed: string, setAside: SetAside[], root = process.cwd(), now = new Date().toISOString()) {
  const file = readProposals(root);
  let added = 0, updated = 0;
  for (const s of setAside) {
    const r = s.row;
    if (!r || !/inconnus du catalogue/.test(s.reason)) continue;
    const scheme = r.ean ? "gtin" : "mpn";
    const value = (r.ean ?? r.mpn)!;
    const key = `${scheme}:${value}`;
    const analysis = proposeMatch(db, r);
    const prev = file.proposals[key];
    const observed = { brand: r.brand, title: r.name, color: r.color ?? null, condition: r.condition, storage_gb: r.storageGb ?? null, ram_gb: r.ramGb ?? null, eprel: r.eprel ?? null, ean: r.ean, mpn: r.mpn };
    if (prev && (prev.status === "valide" || prev.status === "rejete")) {
      prev.last_seen = now; prev.seen_count++;
      if (!prev.feeds.includes(feed)) prev.feeds.push(feed);
      updated++;
      continue;
    }
    file.proposals[key] = {
      key, scheme, value, ...analysis, observed,
      feeds: [...new Set([...(prev?.feeds ?? []), feed])],
      first_seen: prev?.first_seen ?? now, last_seen: now, seen_count: (prev?.seen_count ?? 0) + 1,
    };
    if (prev) updated++; else added++;
  }
  file.updated_at = now;
  writeProposals(file, root);
  return { added, updated, total: Object.keys(file.proposals).length };
}

// ───────────────────────── Correspondances validées (versionnées) ─────────────────────────
export interface ValidatedMatch { scheme: "gtin" | "mpn"; value: string; model_id: string; storage_gb: number; ram_gb: number | null; color: string | null; validated_at: string; evidence: string[] }
export interface MatchFile { _about: string; matches: ValidatedMatch[] }

export function readMatches(root = process.cwd()): MatchFile {
  const f = matchesFile(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as MatchFile) : { _about: MATCH_ABOUT, matches: [] };
}
const MATCH_ABOUT = "Correspondances identifiant (EAN/GTIN ou référence fabricant) → variante exacte, validées manuellement dans l'administration locale à partir d'une proposition de rapprochement. Aucune donnée marchande. Réversible par Git.";

/** Décision manuelle sur une proposition. « valider » exige une proposition sans blocage. */
export function decideProposal(key: string, action: "valider" | "rejeter" | "annuler", root = process.cwd(), now = new Date().toISOString(), note?: string): { ok: true } | { ok: false; error: string } {
  const file = readProposals(root);
  const p = file.proposals[key];
  if (!p) return { ok: false, error: "proposition inconnue" };
  const matches = readMatches(root);
  if (action === "valider") {
    if (p.status !== "a_valider" || !p.candidate || p.blockers.length) return { ok: false, error: "proposition incomplète ou bloquée : validation impossible" };
    if (matches.matches.some((m) => m.scheme === p.scheme && m.value === p.value)) return { ok: false, error: "identifiant déjà validé" };
    matches.matches.push({ scheme: p.scheme, value: p.value, model_id: p.candidate.model_id, storage_gb: p.candidate.storage_gb, ram_gb: p.candidate.ram_gb, color: p.observed.color, validated_at: now.slice(0, 10), evidence: p.evidence });
    p.status = "valide";
  } else if (action === "rejeter") {
    p.status = "rejete";
  } else {
    // Annulation : retire la correspondance validée éventuelle, puis la proposition redevient à examiner.
    matches.matches = matches.matches.filter((m) => !(m.scheme === p.scheme && m.value === p.value));
    p.status = p.blockers.length || !p.candidate ? "incomplet" : "a_valider";
  }
  p.decided_at = now;
  if (note) p.decision_note = note;
  matches.matches.sort((a, b) => a.model_id.localeCompare(b.model_id) || a.value.localeCompare(b.value));
  fs.writeFileSync(matchesFile(root), JSON.stringify({ _about: MATCH_ABOUT, matches: matches.matches }, null, 2) + "\n");
  writeProposals(file, root);
  return { ok: true };
}

/** Au build : charge les correspondances validées dans product_ids (jamais par-dessus un rattachement différent). */
export function importValidatedMatches(db: DatabaseSync, stats: { notes: string[] }, root = process.cwd()): number {
  ensureProductIds(db);
  const known = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((r) => r.id));
  let n = 0;
  for (const m of readMatches(root).matches) {
    if (!known.has(m.model_id)) { stats.notes.push(`correspondance ignorée, fiche absente : ${m.model_id}`); continue; }
    if (saveVariantId(db, m.scheme, m.value, m.model_id, { storage_gb: m.storage_gb, ram_gb: m.ram_gb, color: m.color, region: null }, { added: 0, updated: 0, notes: stats.notes }, "Validation manuelle (flux)")) n++;
  }
  return n;
}
