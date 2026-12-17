import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { clearPhotoEdges } from "../src/lib/range-photo";
import { localPhoto, PHOTO_MAX, type PhotoSize } from "../src/lib/photo-path";
import { assertAllowed, botUserAgent } from "../src/lib/user-agent";

/** Une seule conversion côté serveur, pour les fiches et les vignettes. */
export async function studioWebp(input: Buffer, size: PhotoSize) {
  const { data, info: { width, height } } = await sharp(input).rotate()
    .resize({ width: PHOTO_MAX[size], height: PHOTO_MAX[size], fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  const removed = clearPhotoEdges({ data: pixels, width, height });
  // Un appareil très clair ou vu de profil peut occuper très peu de place.
  // En cas de détourage excessif, conserver l'image d'origine.
  const source = removed >= width * height * .99
    ? sharp(input).rotate().resize({ width, height, fit: "inside" })
    : sharp(data, { raw: { width, height, channels: 4 } });
  return source.webp({ quality: 82, effort: 5 }).toBuffer();
}

/**
 * Conversion des photos Open Icecat en WebP (voir src/lib/photo-path.ts).
 * Chaque image n'est téléchargée qu'une fois : un fichier déjà présent est conservé. Un échec (réseau, image
 * illisible) n'arrête rien : la photo reste servie depuis son adresse d'origine.
 */
export async function convertPhotos(db: DatabaseSync, root = process.cwd()) {
  const rows = db.prepare("SELECT url, thumb_url FROM media WHERE kind='photo' AND provider='Icecat'").all() as { url: string; thumb_url: string | null }[];
  const jobs = new Map<string, { src: string; size: PhotoSize }>();
  const add = (src: string | null, size: PhotoSize) => {
    const rel = localPhoto(src, size);
    if (src && rel && !jobs.has(rel)) jobs.set(rel, { src, size });
  };
  // Grande photo de la fiche : image d'origine. Vignettes : version moyenne d'Icecat, sinon l'origine.
  for (const r of rows) { add(r.url, "l"); add(r.thumb_url ?? r.url, "s"); }
  const stats = { converted: 0, kept: 0, failed: 0, before: 0, after: 0 };
  const failures: string[] = [];
  const queue = [...jobs.entries()];
  const ua = botUserAgent();
  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [rel, { src, size }] = next;
      const out = path.join(root, "public", rel);
      if (fs.existsSync(out)) { stats.kept++; continue; }
      try {
        assertAllowed(src);
        const res = await fetch(src, { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const input = Buffer.from(await res.arrayBuffer());
        const webp = await studioWebp(input, size);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, webp);
        stats.converted++; stats.before += input.length; stats.after += webp.length;
      } catch (e) {
        stats.failed++;
        if (failures.length < 5) failures.push(`${src} (${(e as Error).message})`);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { ...stats, total: jobs.size, failures };
}
