// Tableau « Smartphones 2023 → 2026 » (document fourni par le propriétaire du site) : complète uniquement les champs vides
// des fiches existantes. Une valeur déjà présente (officielle, autorisée ou saisie) n'est jamais remplacée : un écart est
// seulement signalé dans audit/tableau-ecarts.csv. Les valeurs approximatives (≈), non communiquées ou imprécises sont ignorées.
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { chipIndexes, chipScore, tierFromScore, type ChipMeasures } from "../src/lib/chips";

export const TABLEAU_SOURCE = "Tableau « Smartphones 2023–2026 » (document fourni à PickJust, décembre 2026)";

export interface TableauRow { brand: string; name: string; values: Record<string, string | number> }

const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const vague = (s: string) => /≈|n\.c\./i.test(s);

/** Valeurs exploitables d'une ligne du tableau (clés identiques à la table specs). */
export function parseRow(cols: string[]): Record<string, string | number> {
  const [, , , screen, chip, ram, photo, battery, weight] = cols;
  const v: Record<string, string | number> = {};
  if (!vague(screen)) {
    const size = screen.match(/^([\d,]+)"/);
    if (size) v.screen_in = num(size[1]);
    const hz = screen.match(/(\d+) Hz/);
    if (hz) v.refresh_hz = Number(hz[1]);
    const tech = screen.match(/\b(pOLED|LTPO|AMOLED\+?|OLED|LCD)\b/);
    if (tech && !/pliable/.test(screen)) v.screen_tech = tech[1] === "LTPO" ? "OLED LTPO" : tech[1];
  }
  // Puce : une seule puce nommée (pas « A / B », ni « selon marché »).
  if (chip && !/\/|selon/.test(chip)) v.chip = chip.replace(/\s*\((?:Europe|\d+ nm)\)/, "").trim();
  const r = ram.match(/^(\d+)(?:-\d+)?(?: Go)? \//);
  if (r && !vague(ram.split("/")[0])) v.ram_gb = Number(r[1]);
  const cams = parseCameras(photo);
  if (cams) { v.cameras = cams.text; v.optical_zoom = cams.zoom; }
  if (!vague(battery)) {
    const b = battery.match(/^([\d\s]+) mAh/);
    if (b) v.battery_mah = num(b[1]);
    const w = battery.match(/\/ ([\d,]+) W/); // charge filaire (pas « MagSafe » ni « Qi2 »)
    if (w) v.charge_w = num(w[1]);
  }
  const g = weight.match(/^(\d+) g$/);
  if (g) v.weight_g = Number(g[1]);
  return v;
}

/** « 50 + 12 UW + 10 (3x) + 5 macro » → texte lisible et zoom optique ; null si un capteur n'est pas chiffré. */
export function parseCameras(s: string): { text: string; zoom: number } | null {
  const parts = s.split(" + ");
  const out: string[] = [];
  let zoom = 1;
  for (const [i, p] of parts.entries()) {
    const m = p.trim().match(/^([\d,]+)(?: \(1"\))?(?: (UW|macro))?(?: \(([\d,]+)x\))?$/);
    if (!m) return null;
    const mp = m[1].replace(".", ",");
    if (m[3]) { zoom = Math.max(zoom, num(m[3])); out.push(`${mp} Mpx téléobjectif ${m[3]}x`); }
    else if (m[2] === "UW") out.push(`${mp} Mpx ultra grand-angle`);
    else if (m[2] === "macro") out.push(`${mp} Mpx macro`);
    else out.push(i === 0 ? `${mp} Mpx principal` : `${mp} Mpx`);
  }
  return { text: out.join(", "), zoom };
}

export function readTableau(file = path.join(process.cwd(), "data", "sources", "tableau-2023-2026.txt")): (TableauRow & { cols: string[] })[] {
  return fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
    const cols = l.split("|").map((c) => c.trim());
    return { brand: cols[0], name: cols[1], cols, values: parseRow(cols) };
  });
}

const key = (brand: string, name: string) => name.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(new RegExp(`^${brand}\\s+`), "").replace(/\s+/g, " ").trim();

/** « Redmi 15C / 15C 5G » → ["Redmi 15C", "Redmi 15C 5G"] : une ligne qui regroupe deux variantes vaut pour chacune. */
export function variantNames(name: string): string[] {
  const [first, ...rest] = name.split(" / ");
  if (!rest.length) return [name];
  const words = first.split(" ");
  const prefix = words.slice(0, -1).join(" ");
  return [first, ...rest.map((r) => (r.split(" ")[0] === words[words.length - 1] || /^[A-Z]?\d/.test(r) ? `${prefix} ${r}`.trim() : r))];
}

/** Fiche existante correspondant à une ligne : nom identique, ou même nom + « 5G » s'il n'existe pas de variante sans 5G. */
export function matchModel(db: DatabaseSync, brand: string, name: string): string | null {
  const rows = db.prepare("SELECT id, name FROM models WHERE brand_id=? AND is_test=0").all(brand) as { id: string; name: string }[];
  const k = key(brand, name);
  const exact = rows.find((r) => key(brand, r.name) === k);
  if (exact) return exact.id;
  if (/5g$/.test(k)) return null;
  return rows.find((r) => key(brand, r.name) === `${k} 5g`)?.id ?? null;
}

/** Toutes les fiches visées par une ligne (une par variante nommée). */
export function matchModels(db: DatabaseSync, brand: string, name: string): string[] {
  return [...new Set(variantNames(name).map((n) => matchModel(db, brand, n)).filter((x): x is string => !!x))];
}

const TOL: Record<string, number> = { battery_mah: 0.02, weight_g: 0.015, screen_in: 0.01, charge_w: 0, refresh_hz: 0, ram_gb: 0, optical_zoom: 0.05 };

export interface TableauResult { matched: number; unmatched: string[]; filled: { id: string; key: string; value: unknown }[]; conflicts: { id: string; name: string; key: string; ours: unknown; source: string; tableau: unknown }[] }

export function importTableau(db: DatabaseSync): TableauResult {
  const res: TableauResult = { matched: 0, unmatched: [], filled: [], conflicts: [] };
  const { general: scores, gaming } = chipIndexes(JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "chip-scores.json"), "utf8")) as { mesures: ChipMeasures });
  const get = db.prepare("SELECT value, source_name FROM specs WHERE model_id=? AND key=? AND kind='annonce'");
  const put = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,'annonce',?,NULL,NULL,'editorial')
    ON CONFLICT(model_id, key, kind) DO NOTHING`);
  for (const row of readTableau()) {
    const ids = matchModels(db, row.brand, row.name);
    if (!ids.length) { res.unmatched.push(`${row.brand} ${row.name}`); continue; }
    for (const id of ids) {
    res.matched++;
    for (const [k, v] of Object.entries(row.values)) {
      const prev = get.get(id, k) as { value: string; source_name: string } | undefined;
      if (!prev) {
        put.run(id, k, JSON.stringify(v), TABLEAU_SOURCE);
        res.filled.push({ id, key: k, value: v });
        if (k === "chip") {
          const sc = chipScore(String(v), scores);
          const gm = chipScore(String(v), gaming);
          if (sc !== null) for (const [ck, cv] of [["chip_score", sc], ["chip_tier", tierFromScore(sc)], ...(gm !== null ? [["chip_gaming", gm] as const] : [])] as const)
            if (!get.get(id, ck)) put.run(id, ck, JSON.stringify(cv), "Indice PickJust de puissance des puces (indicatif)");
        }
        continue;
      }
      if (prev.source_name === TABLEAU_SOURCE || !(k in TOL)) continue;
      const ours = Number(JSON.parse(prev.value));
      if (Number.isFinite(ours) && Math.abs(ours - Number(v)) > TOL[k] * Math.max(ours, 1))
        res.conflicts.push({ id, name: row.name, key: k, ours, source: prev.source_name, tableau: v });
    }
    }
  }
  return res;
}

// ───────────── Relevés manuels sur pages officielles (data/sources/official-releves.json) ─────────────

interface Releves { checked_at: string; sources: Record<string, string>; models: Record<string, { src: string; url: string; values: Record<string, unknown>; replaceEditorial?: string[]; correctAuthorized?: string[]; note?: string;
  /** Capacités (et RAM) lues sur la page officielle : ajoutées seulement si absentes, jamais modifiées. */
  configs?: { storage: number; ram: number | null }[] }> }

/**
 * Valeurs relevées à la main sur une page officielle (assistance Apple, aide Pixel…) pour des modèles sans page produit
 * encore en ligne. Niveau « officiel » avec l'URL de la page ; complète uniquement les champs vides.
 * Exception explicite : les clés listées dans `replaceEditorial` remplacent une valeur de niveau « editorial »
 * (saisie à revérifier), jamais une valeur officielle ou autorisée.
 * Correction explicite : les clés listées dans `correctAuthorized` remplacent aussi une valeur « autorise » (Open Icecat)
 * reconnue fausse ; passée au niveau « officiel », elle n'est plus jamais réécrite par un import Icecat ultérieur.
 */
export function importReleves(db: DatabaseSync, file = path.join(process.cwd(), "data", "sources", "official-releves.json")) {
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as Releves;
  const exists = db.prepare("SELECT 1 FROM models WHERE id=?");
  const put = db.prepare(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,'annonce',?,?,?,'officiel')
    ON CONFLICT(model_id, key, kind) DO NOTHING`);
  const replace = db.prepare(`UPDATE specs SET value=?, source_name=?, source_url=?, checked_at=?, level='officiel'
    WHERE model_id=? AND key=? AND kind='annonce' AND level='editorial'`);
  const correct = db.prepare(`UPDATE specs SET value=?, source_name=?, source_url=?, checked_at=?, level='officiel'
    WHERE model_id=? AND key=? AND kind='annonce' AND level IN ('editorial','autorise')`);
  let addConfig: ReturnType<DatabaseSync["prepare"]> | null = null;
  const res = { filled: 0, replaced: 0, configs: 0, unknown: [] as string[] };
  for (const [id, m] of Object.entries(data.models)) {
    if (!exists.get(id)) { res.unknown.push(id); continue; }
    const src = m.note ? `${data.sources[m.src]} — ${m.note}` : data.sources[m.src];
    for (const [k, v] of Object.entries(m.values)) {
      const added = Number(put.run(id, k, JSON.stringify(v), src, m.url, data.checked_at).changes);
      res.filled += added;
      if (!added && m.correctAuthorized?.includes(k)) res.replaced += Number(correct.run(JSON.stringify(v), src, m.url, data.checked_at, id, k).changes);
      else if (!added && m.replaceEditorial?.includes(k)) res.replaced += Number(replace.run(JSON.stringify(v), src, m.url, data.checked_at, id, k).changes);
    }
    for (const c of m.configs ?? []) {
      addConfig ??= db.prepare("INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES (?,?,?,?) ON CONFLICT(id) DO NOTHING");
      res.configs += Number(addConfig.run(`${id}-${c.storage}`, id, c.storage, c.ram).changes);
    }
  }
  return res;
}
