/**
 * Xiaomi, REDMI, POCO : mi.com refuse les robots identifiés (403, robots.txt compris). Plus aucune requête automatisée
 * n'y est faite. Les fiches gardent les relevés archivés dans data/sources/xiaomi-archive.json (modèles, caractéristiques,
 * capacités, preuve de commercialisation en France), chacun avec sa page source et sa date de relevé. Aucun prix n'est
 * archivé : sans offre autorisée (saisie manuelle, flux Awin…), la fiche n'affiche aucun prix actuel.
 * Les données d'autres sources (saisie vérifiée, Icecat, EPREL…) ne sont jamais écrasées par une valeur plus ancienne,
 * sauf la saisie éditoriale, que le relevé officiel remplaçait déjà.
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

interface ArchivedSpec { key: string; value: string; kind: string; source_name: string; source_url: string | null; checked_at: string | null; level: string | null }
export interface ArchivedModel {
  id: string; brand_id: string; series: { id: string; name: string } | null; name: string; family: string | null; os: string | null;
  form_factor: string | null; france: string | null; release: { date: string; scope: string; source: string | null; level: string | null } | null;
  discontinued: boolean; specs: ArchivedSpec[]; configs: { storage: number; ram: number | null }[];
}
export interface XiaomiArchive { archived_at: string; models: ArchivedModel[] }

export function readXiaomiArchive(root = process.cwd()): XiaomiArchive | null {
  const f = path.join(root, "data", "sources", "xiaomi-archive.json");
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as XiaomiArchive) : null;
}

export function importXiaomiArchive(db: DatabaseSync, stats: { added: number; updated: number; notes: string[] }, archive = readXiaomiArchive()) {
  if (!archive) return;
  const now = new Date().toISOString();
  const brand = db.prepare("SELECT 1 FROM brands WHERE id=?");
  const series = db.prepare("INSERT INTO series (id, brand_id, name) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING");
  const exists = db.prepare("SELECT fr_status FROM models WHERE id=?");
  const insert = db.prepare(`INSERT INTO models (id, brand_id, series_id, name, family, os, form_factor, release_date, release_scope, release_source,
    fr_status, fr_source, discontinued, created_at, updated_at, release_level) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const confirm = db.prepare("UPDATE models SET fr_status='confirme', fr_source=?, updated_at=? WHERE id=? AND fr_status <> 'confirme'");
  const spec = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(model_id, key, kind) DO UPDATE SET value=excluded.value, source_name=excluded.source_name, source_url=excluded.source_url,
    checked_at=excluded.checked_at, level=excluded.level WHERE specs.level IS NULL OR specs.level='editorial'`);
  const config = db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET ram_gb=COALESCE(configs.ram_gb, excluded.ram_gb)");
  let added = 0, values = 0;
  for (const m of archive.models) {
    if (!brand.get(m.brand_id)) continue; // marque exclue ou absente : rien n'est recréé
    if (m.series) series.run(m.series.id, m.brand_id, m.series.name);
    if (!exists.get(m.id)) {
      insert.run(m.id, m.brand_id, m.series?.id ?? null, m.name, m.family, m.os, m.form_factor, m.release?.date ?? null, m.release?.scope ?? "monde",
        m.release?.source ?? null, m.france ? "confirme" : "a_verifier", m.france, m.discontinued ? 1 : 0, now, now, m.release?.level ?? "communautaire");
      added++;
    } else if (m.france) confirm.run(m.france, now, m.id);
    for (const s of m.specs) values += Number(spec.run(m.id, s.key, s.value, s.kind, s.source_name, s.source_url, s.checked_at, s.level).changes);
    for (const c of m.configs) config.run(`${m.id}-${c.storage}`, m.id, c.storage, c.ram);
  }
  stats.added += added;
  stats.updated += values;
  stats.notes.push(`archive mi.com du ${archive.archived_at} : ${archive.models.length} modèles (${added} créés), ${values} valeurs ; aucune requête vers mi.com, aucun prix`);
}
