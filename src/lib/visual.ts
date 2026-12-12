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

export type Visual =
  | { type: "photo"; src: string; fallback: string; cover?: boolean; crop?: Crop }
  | { type: "illustration"; src: string };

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

/** Nombre de fonds d'écran générés par scripts/gen-fonds.mjs. */
const WALLPAPERS = 12;

export function illustrationFor(form: string | null | undefined, brandId?: string | null, seed?: string | null): string {
  const shape = form === "pliable" ? "pliable" : form === "clapet" ? "clapet" : "smartphone";
  // Smartphone classique : vue de face générique (rendu détouré, WebP) ; pliables et clapets gardent leur dessin.
  if (shape === "smartphone") return "/illustrations/smartphone-face.webp";
  // Avec l'identifiant du modèle : un des fonds d'écran abstraits (scripts/gen-fonds.mjs), toujours le même pour un modèle.
  if (seed) {
    let h = 0;
    for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return `/illustrations/fonds/${shape}-${h % WALLPAPERS}.svg`;
  }
  return brandId ? `/illustrations/${shape}-${screenTone(brandId)}.svg` : `/illustrations/${shape}.svg`;
}

/** Miniature (catalogue, résultats, comparateur) : un visuel officiel détouré autorisé, sinon l'illustration indicative. */
export function cardVisual(media: VisualMedia[] | VisualMedia | null | undefined, form: string | null | undefined, brandId?: string | null, seed?: string | null): Visual {
  const list = Array.isArray(media) ? media : media ? [media] : [];
  const fallback = illustrationFor(form, brandId, seed);
  const clean = list.find((m) => (m.kind ?? "photo") === "photo" && m.quality === "detoure");
  if (clean) {
    const src = clean.thumb_url ?? clean.url;
    const crop = CROPS[src];
    return { type: "photo", src, fallback, ...(crop?.ar ? { crop } : {}) };
  }
  // Les photos libres (prises en main, en magasin…) restent dans la galerie de la fiche : sur les cartes, elles
  // rompraient l'homogénéité du catalogue. Option conservée pour une photo libre de qualité studio (cover).
  return { type: "illustration", src: fallback };
}
