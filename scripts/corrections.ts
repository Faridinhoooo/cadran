/**
 * Corrections vérifiées (data/sources/corrections-verifiees.json), appliquées après toutes les sources, à chaque import.
 * Comparaison stricte : une correction ne s'applique que si la valeur en base est exactement l'ancienne valeur relevée
 * (ou absente si ancienne_valeur vaut null). Si la source change sa valeur, la correction est ignorée et signalée :
 * rien n'est écrasé à l'aveugle. Chaque entrée garde l'ancienne valeur, la citation, l'adresse et la date de relecture.
 *
 * nouvelle_valeur = null : « inconnue vérifiée ». La page officielle relue ne permet pas d'établir la valeur ; le champ doit
 * rester vide. Une valeur venue d'une source non officielle (tableau, saisie éditoriale, communautaire) qui viendrait le
 * remplir est retirée ; une valeur officielle ou autorisée n'est jamais retirée sans comparaison stricte, elle est signalée.
 * Les valeurs vidées dans l'archive mi.com (xiaomi-archive-corrections.json) sont traitées de la même façon, sauf si l'entrée
 * porte « levee » : la décision d'origine reste journalisée, mais une source officielle plus précise (correction vérifiée)
 * a établi la valeur depuis.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

export interface VerifiedCorrection {
  model_id: string; key: string; ancienne_valeur: unknown; nouvelle_valeur: unknown;
  citation: string; source_url: string; relu_le: string; motif?: string;
  /** Niveau de la source : « officiel » (défaut, page constructeur) ou « editorial » (presse, revendeur, base tierce). */
  niveau?: "officiel" | "editorial";
  kind?: "annonce" | "mesure";
  /** Archive mi.com : « inconnue vérifiée » levée par une source officielle postérieure (trace conservée). */
  levee?: { le: string; par: string; valeur: unknown; source_url: string; motif: string };
}

export function readCorrections(root = process.cwd()): VerifiedCorrection[] {
  const dir = path.join(root, "data", "sources");
  const read = (f: string) => (fs.existsSync(path.join(dir, f)) ? (JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).corrections as VerifiedCorrection[]) : []);
  // Archive mi.com : seules les valeurs vidées (inconnues vérifiées) ; les valeurs corrigées sont déjà dans l'archive.
  return [...read("corrections-verifiees.json"), ...read("xiaomi-archive-corrections.json").filter((c) => c.nouvelle_valeur === null && !c.levee), ...read("fiches-2026-12-13.json"), ...read("fiches-2026-12-14.json"), ...read("fiches-detaillees-2026-12-14.json"), ...read("fiches-releve-2026-12-16.json"), ...read("fiches-releve-2026-12-17.json"), ...read("fiches-releve-2026-12-17-presse.json")];
}

const TRUSTED = new Set(["officiel", "autorise"]);

export function applyCorrections(db: DatabaseSync, list: VerifiedCorrection[]) {
  const get = db.prepare("SELECT value, level, source_name FROM specs WHERE model_id=? AND key=? AND kind=?");
  const set = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url,
    checked_at=excluded.checked_at, level=excluded.level`);
  const del = db.prepare("DELETE FROM specs WHERE model_id=? AND key=? AND kind=?");
  const exists = db.prepare("SELECT 1 FROM models WHERE id=?");
  const applied: string[] = [], emptied: string[] = [], skipped: string[] = [];
  for (const c of list) {
    const label = `${c.model_id} ${c.key}`;
    if (!exists.get(c.model_id)) { skipped.push(`${label} (fiche absente)`); continue; }
    const kind = c.kind ?? "annonce";
    const row = get.get(c.model_id, c.key, kind) as { value: string; level: string | null; source_name: string } | undefined;
    const current = row ? JSON.parse(row.value) : null;
    if (c.nouvelle_valeur === null) {
      if (!row) continue; // vide, comme attendu
      if (JSON.stringify(current) === JSON.stringify(c.ancienne_valeur) || !TRUSTED.has(row.level ?? "")) {
        del.run(c.model_id, c.key, kind);
        emptied.push(`${label} (${row.source_name} : ${row.value})`);
      } else skipped.push(`${label} (valeur ${row.level} ${row.value} de « ${row.source_name} » sur un champ vérifié inconnu : à examiner)`);
      continue;
    }
    if (JSON.stringify(current) === JSON.stringify(c.nouvelle_valeur)) continue; // déjà à jour
    if (JSON.stringify(current) !== JSON.stringify(c.ancienne_valeur)) { skipped.push(`${label} (valeur en base ${JSON.stringify(current)} ≠ ancienne valeur relevée)`); continue; }
    set.run(c.model_id, c.key, JSON.stringify(c.nouvelle_valeur), kind, kind === "mesure" ? `Essai indépendant (relu le ${c.relu_le})` : c.niveau === "editorial" ? `Relevé vérifié, source éditoriale (relu le ${c.relu_le})` : `Correction vérifiée sur page officielle (relue le ${c.relu_le})`, c.source_url, c.relu_le, c.niveau ?? "officiel");
    applied.push(label);
  }
  return { applied, emptied, skipped };
}
