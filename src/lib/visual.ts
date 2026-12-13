// Choix du visuel d'une carte, dans l'ordre demandé :
//  1. visuel autorisé détouré du modèle exact ;
//  2. autre photo autorisée du modèle exact (fiche détaillée uniquement : les photos de magasin
//     — main, antivol, étiquette — sont écartées des miniatures) ;
//  3. illustration générique locale, choisie selon la forme connue, légendée « Illustration indicative ».

export interface VisualMedia {
  url: string;
  thumb_url: string | null;
  quality?: string | null;
  kind?: string;
  view?: string | null;
}

import cadrage from "../../data/sources/photo-cadrage.json";

/** Zone utile d'une photo détourée (fractions de l'image, sans les marges blanches) et proportions de l'image. */
export interface Crop { x: number; y: number; w: number; h: number; ar: number }
const CROPS = (cadrage as { cadrages: Record<string, Crop> }).cadrages;

export type Visual = ({ tint?: string } & (
  | { type: "photo"; src: string; fallback: string; cover?: boolean; crop?: Crop }
  | { type: "illustration"; src: string }));

/**
 * Teinte d'écran de l'illustration générique, par marque : seulement une ambiance de couleur pour rythmer le catalogue,
 * jamais une reproduction de l'écran ou du fond d'écran réel du modèle.
 */
const TONES = ["nuit", "sauge", "sable", "ardoise", "lagon", "prune", "aurore"] as const;
const BRAND_TONE: Record<string, (typeof TONES)[number]> = {
  apple: "ardoise", samsung: "nuit", google: "sauge", xiaomi: "sable", redmi: "sable", poco: "sable",
  oneplus: "aurore", honor: "prune", oppo: "lagon", motorola: "prune", realme: "sable", vivo: "nuit",
  nothing: "ardoise", cmf: "ardoise", asus: "aurore", fairphone: "sauge", sony: "ardoise",
};
export function screenTone(brandId: string): (typeof TONES)[number] {
  if (BRAND_TONE[brandId]) return BRAND_TONE[brandId];
  let h = 0;
  for (const c of brandId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

// Rotation relative au bleu du visuel générique. Stable pour une même référence.
const HUE: Record<string, number> = {
  apple: 42, samsung: -8, google: -75, xiaomi: 156, redmi: 120, poco: 185,
  oneplus: 100, honor: 65, oppo: -55, motorola: 83, realme: 170, vivo: 14,
  nothing: 0, cmf: 135, asus: -30, fairphone: -110, sony: 25,
};
export function illustrationTint(brand?: string | null, id?: string | null) {
  if (!brand) return undefined;
  let hash = 0;
  for (const c of id || brand) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  if (id) {
    const sourceHue = [340, 155, 267, 265, 22, 211, 290, 223, 309, 142, 320, 220][wallpaperIndex(id)];
    const brandHue = (HUE[brand] ?? hash % 360) + 218;
    const targetHue = brand === "oneplus" ? 15 : brand === "honor" ? 278 : brandHue;
    return `saturate(.65) hue-rotate(${targetHue - sourceHue + (hash % 13) - 6}deg)`;
  }
  const angle = (HUE[brand] ?? hash % 360) + ((hash % 7) - 3) * 6;
  const saturation = brand === 'nothing' ? 0.1 : [0.74, 0.96, 1.16][(hash >>> 4) % 3];
  return `hue-rotate(${angle}deg) saturate(${saturation}) brightness(${[1, 1.10, 1.22][(hash >>> 2) % 3]})`;
}

/** Nombre de fonds d'écran générés par scripts/gen-fonds.mjs. */
const WALLPAPERS = 12;

export function wallpaperIndex(seed: string): number {
  let hash = 2166136261;
  for (const c of seed) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return (hash >>> 0) % WALLPAPERS;
}

export function illustrationFor(form: string | null | undefined, brandId?: string | null, seed?: string | null): string {
  const shape = form === "pliable" ? "pliable" : form === "clapet" ? "clapet" : "smartphone";
  if (seed) return `/illustrations/fonds/${shape}-${wallpaperIndex(seed)}.svg`;
  if (shape === "smartphone") return "/illustrations/smartphone-face.webp";
  return brandId ? `/illustrations/${shape}-${screenTone(brandId)}.svg` : `/illustrations/${shape}.svg`;
}

/** Miniature (catalogue, résultats, comparateur) : un visuel officiel détouré autorisé, sinon l'illustration indicative. */
export function cardVisual(media: VisualMedia[] | VisualMedia | null | undefined, form: string | null | undefined, brandId?: string | null, seed?: string | null): Visual {
  const list = Array.isArray(media) ? media : media ? [media] : [];
  const fallback = illustrationFor(form, brandId, seed);
  const tint = illustrationTint(brandId, seed);
  const clean = list.find((m) => (m.kind ?? "photo") === "photo" && m.quality === "detoure");
  if (clean) {
    const src = clean.thumb_url ?? clean.url;
    const crop = CROPS[src];
    return { type: "photo", src, fallback, tint, ...(crop?.ar ? { crop } : {}) };
  }
  // Les photos libres (prises en main, en magasin…) restent dans la galerie de la fiche : sur les cartes, elles
  // rompraient l'homogénéité du catalogue. Option conservée pour une photo libre de qualité studio (cover).
  return { type: "illustration", src: fallback, tint };
}
