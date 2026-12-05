/**
 * Cadrage des photos détourées (Icecat) : mesure une fois la zone utile de chaque image (marges blanches retirées)
 * et l'enregistre dans data/sources/photo-cadrage.json, en fractions de l'image : { x, y, w, h }, et ses proportions ar = largeur / hauteur.
 * Les cartes du catalogue s'en servent pour afficher tous les téléphones à la même taille, quelle que soit la marge
 * blanche de l'image d'origine. Aucune image n'est modifiée ni réhébergée.
 *
 * Usage : CATALOG_DB=… npx tsx scripts/photo-cadrage.ts   (ne télécharge que les images pas encore mesurées)
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";

const OUT = path.join(process.cwd(), "data", "sources", "photo-cadrage.json");
const db = new DatabaseSync(process.env.CATALOG_DB ?? path.join(process.cwd(), "data", "catalog.db"));
const urls = (db.prepare("SELECT DISTINCT COALESCE(thumb_url, url) u FROM media WHERE quality='detoure' AND kind='photo'").all() as { u: string }[]).map((r) => r.u);
const known: Record<string, { x: number; y: number; w: number; h: number; ar: number }> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")).cadrages ?? {} : {};
const r4 = (n: number) => Math.round(n * 10000) / 10000;

async function main() {
let added = 0;
for (const u of urls) {
  if (known[u]?.ar) continue;
  // Icecat seulement (catalogue ouvert, déjà source des visuels) ; jamais d'autre hôte.
  if (!/^https:\/\/images\.icecat\.biz\//.test(u)) continue;
  const res = await fetch(u);
  if (!res.ok) { console.warn("échec", res.status, u); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(buf).metadata();
  const { info } = await sharp(buf).flatten({ background: "#ffffff" }).trim({ background: "#ffffff", threshold: 18 }).toBuffer({ resolveWithObject: true });
  const W = meta.width!, H = meta.height!;
  const left = -(info.trimOffsetLeft ?? 0), top = -(info.trimOffsetTop ?? 0);
  known[u] = { x: r4(left / W), y: r4(top / H), w: r4(info.width / W), h: r4(info.height / H), ar: r4(W / H) };
  added++;
  await new Promise((r) => setTimeout(r, 250));
}
fs.writeFileSync(OUT, JSON.stringify({ _about: "Zone utile des photos détourées (fractions de l'image), mesurée par scripts/photo-cadrage.ts. Sert uniquement au cadrage d'affichage.", cadrages: known }, null, 1) + "\n");
console.log(`${added} ajoutées, ${Object.keys(known).length} au total`);
}
main();
