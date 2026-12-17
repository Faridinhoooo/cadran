/**
 * Photos fabricant (Open Icecat) servies par le site en WebP, à la taille utile, au lieu des JPEG d'origine
 * chargés depuis images.icecat.biz (50 à 270 Ko chacun). Icecat recommande d'ailleurs d'héberger soi-même les images
 * plutôt que de pointer vers ses liens. Les fichiers sont produits à l'import par scripts/photos-webp.ts dans
 * public/photos/ (non versionné) ; si un fichier manque, l'affichage revient à l'adresse d'origine.
 *
 * Le nom du fichier reprend l'empreinte qu'Icecat donne déjà à chaque image (40 caractères hexadécimaux) :
 * même adresse d'origine → même fichier, sans table de correspondance.
 */
export type PhotoSize = "s" | "l";

/** Largeur ou hauteur maximale de chaque taille : vignettes (cartes, comparateur, petites vues) et grande photo des fiches. */
export const PHOTO_MAX: Record<PhotoSize, number> = { s: 480, l: 1000 };

const ICECAT = /^https:\/\/images\.icecat\.biz\/img\/[a-z_]+\/([0-9a-f]{16,64})\.(?:jpe?g|png|webp)$/i;

/** Chemin local du WebP pour une photo Icecat, ou null pour toute autre adresse (laissée telle quelle). */
export function localPhoto(url: string | null | undefined, size: PhotoSize): string | null {
  const m = url ? ICECAT.exec(url) : null;
  return m ? `/photos/transparent/${size}/${m[1].toLowerCase()}.webp` : null;
}

/**
 * Une image rendue côté serveur peut échouer avant que React n'écoute onError : au montage, une photo WebP locale
 * déjà en échec (chargement terminé sans pixels) déclenche le même repli vers l'adresse d'origine.
 */
export function failedBeforeHydration(el: HTMLImageElement | null, onFail: () => void): void {
  if (el && el.complete && el.naturalWidth === 0 && el.currentSrc.includes("/photos/")) onFail();
}
