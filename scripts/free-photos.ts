// Photos libres validées (data/sources/photos-libres.json) : photos Wikimedia Commons sous licence compatible,
// contrôlées visuellement (« ok » dans validations.json). La liste est versionnée et importée à chaque build,
// sans interroger Wikimedia : le site en ligne affiche exactement les photos validées, avec auteur et licence.
//   npx tsx scripts/free-photos.ts   → régénère la liste depuis la base locale et les décisions de validation
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

export interface FreePhoto {
  model_id: string; view: string; url: string; thumb_url: string; license: string; author: string | null;
  source_url: string; uploaded_at: string | null; quality: string;
}
const OK_LICENSE = /^(CC0|Public domain|CC BY(-SA)? [\d.]+|CC BY(-SA)?)/i;
const file = (root: string) => path.join(root, "data", "sources", "photos-libres.json");

export function loadFreePhotos(root = process.cwd()): FreePhoto[] {
  const f = file(root);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).photos ?? []) as FreePhoto[] : [];
}

/** Importe les photos de la liste ; une photo sans licence compatible ou non validée « ok » est ignorée. */
export function importFreePhotos(db: DatabaseSync, stats: { added: number; updated: number; notes: string[] }, root = process.cwd()) {
  const validations = JSON.parse(fs.readFileSync(path.join(root, "data", "sources", "validations.json"), "utf8")).models ?? {};
  const known = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((r) => r.id));
  const ins = db.prepare(`INSERT INTO media (model_id, kind, view, url, thumb_url, color, license, author, source_url, provider, checked_at, uploaded_at, quality)
    VALUES (?, 'photo', ?, ?, ?, NULL, ?, ?, ?, 'Wikimedia Commons', ?, ?, ?)
    ON CONFLICT(model_id, url) DO UPDATE SET license=excluded.license, author=excluded.author, checked_at=excluded.checked_at`);
  for (const p of loadFreePhotos(root)) {
    if (!known.has(p.model_id)) { stats.notes.push(`photo libre ignorée, fiche absente : ${p.model_id}`); continue; }
    if (!OK_LICENSE.test(p.license) || validations[p.model_id]?.photos?.[p.url] !== "ok") { stats.notes.push(`photo libre ignorée (licence ou validation) : ${p.url}`); continue; }
    ins.run(p.model_id, p.view, p.url, p.thumb_url, p.license, p.author, p.source_url, new Date().toISOString(), p.uploaded_at, p.quality);
    stats.added++;
  }
}

/** Régénère la liste depuis la base locale : photos Wikimedia validées « ok ». */
export function exportFreePhotos(db: DatabaseSync, root = process.cwd()) {
  const validations = JSON.parse(fs.readFileSync(path.join(root, "data", "sources", "validations.json"), "utf8")).models ?? {};
  const photos: FreePhoto[] = [];
  for (const [model_id, v] of Object.entries(validations as Record<string, { photos?: Record<string, string> }>))
    for (const [url, s] of Object.entries(v.photos ?? {})) {
      if (s !== "ok") continue;
      const r = db.prepare("SELECT view, thumb_url, license, author, source_url, uploaded_at, quality FROM media WHERE model_id=? AND url=? AND provider='Wikimedia Commons'").get(model_id, url) as Omit<FreePhoto, "model_id" | "url"> | undefined;
      if (r && OK_LICENSE.test(r.license)) photos.push({ model_id, url, ...r });
    }
  photos.sort((a, b) => a.model_id.localeCompare(b.model_id) || a.url.localeCompare(b.url));
  fs.writeFileSync(file(root), JSON.stringify({
    _about: "Photos Wikimedia Commons sous licence libre, contrôlées visuellement (validations.json : « ok »). Importées à chaque build sans interroger Wikimedia. Régénérer avec : npx tsx scripts/free-photos.ts",
    photos,
  }, null, 2) + "\n");
  return photos.length;
}

if (process.argv[1]?.endsWith("free-photos.ts")) {
  (async () => {
    const { openDb } = await import("../src/lib/db");
    console.log(`${exportFreePhotos(openDb())} photos libres validées écrites dans data/sources/photos-libres.json`);
  })();
}
