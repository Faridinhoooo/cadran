/**
 * Compléments de support logiciel (data/sources/support-complements.json), appliqués après les autres sources de support.
 * Chaque entrée renseigne UN champ de la table support, seulement s'il est encore vide :
 *  - security_frequency : fréquence des correctifs (texte, cadence observée ou annoncée, avec son périmètre) ;
 *  - upgrade_count : nombre de mises à niveau majeures annoncé ;
 *  - upgrade_commitment : texte exact de l'engagement (durée en années, version finale annoncée…) ;
 *  - security_years : durée annoncée des correctifs, sans date de départ ni échéance (aucune date n'est calculée).
 * La table support ne porte qu'un niveau par fiche : un relevé éditorial n'est jamais ajouté à une fiche officielle,
 * et rien n'est ajouté à une fiche « aucune durée publiée » (consulte, absence_verifiee) sans arbitrage : une entrée officielle
 * portant « arbitrage » {le, par, motif} (décision explicite du responsable éditorial) y est appliquée. Ces cas, et
 * les entrées « en_attente » du fichier, restent en attente avec leur raison. La provenance de chaque valeur appliquée
 * est conservée dans support_complements (une ligne par modèle et par champ : pas de doublon à la reconstruction).
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

export type SupportField = "security_frequency" | "upgrade_count" | "upgrade_commitment" | "security_years";
export interface SupportComplement {
  model_id: string; champ: SupportField | null; valeur: string | number | null; niveau: "officiel" | "editorial";
  perimetre: string | null; source_url: string; citation: string; relu_le: string;
  statut: "a_appliquer" | "en_attente"; raison?: string;
  /** Décision explicite autorisant l'ajout sur une fiche « consulte » / « absence_verifiee » (entrée officielle seulement). */
  arbitrage?: { le: string; par: string; motif: string };
}

const FIELDS = new Set<SupportField>(["security_frequency", "upgrade_count", "upgrade_commitment", "security_years"]);
const OFFICIAL_ROW = new Set(["officiel", "autorise"]);
const NO_POLICY_ROW = new Set(["consulte", "absence_verifiee"]);

export function readSupportComplements(root = process.cwd()): SupportComplement[] {
  const f = path.join(root, "data", "sources", "support-complements.json");
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).complements as SupportComplement[]) : [];
}

export function applySupportComplements(db: DatabaseSync, list: SupportComplement[]) {
  const exists = db.prepare("SELECT 1 FROM models WHERE id=?");
  const row = db.prepare("SELECT * FROM support WHERE model_id=?");
  const prov = db.prepare("SELECT value FROM support_complements WHERE model_id=? AND field=?");
  const keep = db.prepare(`INSERT INTO support_complements (model_id, field, value, level, scope, source_url, citation, checked_at) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(model_id, field) DO UPDATE SET value=excluded.value, level=excluded.level, scope=excluded.scope, source_url=excluded.source_url,
    citation=excluded.citation, checked_at=excluded.checked_at`);
  const create = db.prepare(`INSERT INTO support (model_id, source_name, source_url, policy_url, checked_at, level) VALUES (?,?,?,?,?,?)`);
  const r = { applied: [] as string[], already: [] as string[], filled: [] as string[], absent: [] as string[], pending: [] as string[] };
  for (const c of list) {
    const label = `${c.model_id} ${c.champ ?? "?"}`;
    if (c.statut !== "a_appliquer" || !c.champ || !FIELDS.has(c.champ) || c.valeur === null) { r.pending.push(`${label} (${c.raison ?? "non représentable"})`); continue; }
    if (!exists.get(c.model_id)) { r.absent.push(label); continue; }
    const value = JSON.stringify(c.valeur);
    const p = prov.get(c.model_id, c.champ) as { value: string } | undefined;
    let s = row.get(c.model_id) as Record<string, unknown> | undefined;
    if (p && p.value === value && s && JSON.stringify(s[c.champ]) === value) { r.already.push(label); continue; } // déjà appliqué (reconstruction)
    if (s && s[c.champ] !== null && s[c.champ] !== undefined) { r.filled.push(`${label} (déjà ${JSON.stringify(s[c.champ])})`); continue; }
    if (s && OFFICIAL_ROW.has(String(s.level)) && c.niveau !== "officiel") { r.pending.push(`${label} (fiche de support officielle : relevé éditorial non mélangé)`); continue; }
    const arbitrated = c.niveau === "officiel" && !!c.arbitrage?.le && !!c.arbitrage?.par;
    if (s && NO_POLICY_ROW.has(String(s.level)) && !arbitrated && !(c.champ === "security_frequency" && c.niveau === "officiel")) { r.pending.push(`${label} (fiche « ${s.level} » : constat officiel sans durée publiée, à arbitrer)`); continue; }
    if (!s) {
      create.run(c.model_id, c.niveau === "officiel" ? `Relevé vérifié sur page officielle (relu le ${c.relu_le})` : `Relevé vérifié, source éditoriale (relu le ${c.relu_le})`,
        c.source_url, c.source_url, c.relu_le, c.niveau === "officiel" ? "officiel" : "editorial");
      s = row.get(c.model_id) as Record<string, unknown>;
    }
    db.prepare(`UPDATE support SET ${c.champ}=? WHERE model_id=? AND ${c.champ} IS NULL`).run(c.valeur, c.model_id);
    keep.run(c.model_id, c.champ, value, c.niveau, c.perimetre, c.source_url, c.citation, c.relu_le);
    r.applied.push(label);
  }
  return r;
}
