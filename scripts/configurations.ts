/**
 * Configurations vérifiées (data/sources/configurations-verifiees.json) : couples mémoire vive / stockage réellement
 * commercialisés, relevés sur la fiche officielle du modèle ou chez un revendeur identifié. Les capacités de la base sont indexées par stockage seul
 * (« modèle-Go ») : une capacité vendue avec une seule mémoire vive la reçoit ; une capacité vendue avec plusieurs
 * mémoires vives garde une mémoire vive inconnue (aucun produit cartésien, aucune valeur choisie au hasard), et la liste
 * exacte des couples est publiée dans le champ « ram_configs ». Aucune capacité n'est créée ni supprimée : si les
 * capacités de la base diffèrent de celles du relevé, le modèle est ignoré et signalé.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

export interface VerifiedConfig {
  model_id: string;
  couples: [number, number][]; // [mémoire vive Go, stockage Go]
  source_url: string;
  relu_le: string;
  citation: string;
  niveau?: "officiel" | "editorial";
}

export function readVerifiedConfigs(root = process.cwd()): VerifiedConfig[] {
  const f = path.join(root, "data", "sources", "configurations-verifiees.json");
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).configurations as VerifiedConfig[]) : [];
}

const storageText = (gb: number) => (gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} To` : `${gb} Go`);

/** Texte public des couples, dans l'ordre stockage puis mémoire vive : « 6 Go + 128 Go · 8 Go + 128 Go ». */
export function couplesText(couples: [number, number][]): string {
  return [...couples].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([r, s]) => `${r} Go + ${storageText(s)}`).join(" · ");
}

export function applyVerifiedConfigs(db: DatabaseSync, list: VerifiedConfig[]) {
  const applied: string[] = [], skipped: string[] = [];
  const storages = db.prepare("SELECT storage_gb FROM configs WHERE model_id=? AND storage_gb>0 ORDER BY storage_gb");
  const setRam = db.prepare("UPDATE configs SET ram_gb=? WHERE model_id=? AND storage_gb=?");
  const spec = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?, 'ram_configs', ?, 'annonce', ?, ?, ?, ?)
    ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url, checked_at=excluded.checked_at, level=excluded.level`);
  for (const c of list) {
    const inDb = (storages.all(c.model_id) as { storage_gb: number }[]).map((r) => r.storage_gb);
    const documented = [...new Set(c.couples.map(([, s]) => s))].sort((a, b) => a - b);
    if (!inDb.length) { skipped.push(`${c.model_id} (aucune capacité en base)`); continue; }
    if (inDb.join(",") !== documented.join(",")) { skipped.push(`${c.model_id} (capacités en base ${inDb.join("/")} ≠ relevé ${documented.join("/")})`); continue; }
    for (const s of documented) {
      const rams = [...new Set(c.couples.filter(([, st]) => st === s).map(([r]) => r))];
      setRam.run(rams.length === 1 ? rams[0] : null, c.model_id, s);
    }
    const level = c.niveau ?? "officiel";
    const source = level === "editorial" ? "Configurations relevées chez un revendeur" : "Configurations vérifiées sur page officielle";
    spec.run(c.model_id, JSON.stringify(couplesText(c.couples)), `${source} (relues le ${c.relu_le})`, c.source_url, c.relu_le, level);
    applied.push(c.model_id);
  }
  return { applied, skipped };
}
