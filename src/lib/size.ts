// Formats d'écran : seule source des bornes pour le questionnaire, le filtre, le score et les textes.
// Module sans dépendance, utilisable côté navigateur (questionnaire) comme côté serveur (moteur).

export type SizePref = "compact" | "standard" | "grand" | "pliable";

/**
 * Bornes des formats d'écran classiques, en pouces (diagonale annoncée de l'écran principal) :
 * compact ≤ 6,3 · standard > 6,3 et < 6,7 · grand ≥ 6,7. Un pliable est toujours « pliable », quelle que soit sa diagonale.
 */
export const SIZE_BOUNDS = { compactMax: 6.3, grandMin: 6.7 } as const;

/** Format d'un modèle d'après les données publiées ; null si la diagonale est inconnue. Arrondi au centième (6,30 = 6,3). */
export function sizeClass(m: { form_factor: string | null; specs: Record<string, unknown> }): SizePref | null {
  if (m.form_factor === "pliable") return "pliable";
  const raw = typeof m.specs.screen_in === "number" && Number.isFinite(m.specs.screen_in) ? m.specs.screen_in : null;
  if (raw === null) return null;
  const inch = Math.round(raw * 100) / 100;
  return inch <= SIZE_BOUNDS.compactMax ? "compact" : inch >= SIZE_BOUNDS.grandMin ? "grand" : "standard";
}

/**
 * Écart (en pouces) entre une diagonale et le format souhaité : 0 dans le format, sinon distance à la borne la plus
 * proche. null si inconnu ou si l'un des deux est pliable (pas de distance entre un pliable et un écran classique).
 */
export function sizeDistance(m: { form_factor: string | null; specs: Record<string, unknown> }, size: SizePref): number | null {
  const c = sizeClass(m);
  if (c === null) return null;
  if (c === size) return 0;
  if (c === "pliable" || size === "pliable") return null;
  const inch = Math.round((m.specs.screen_in as number) * 100) / 100;
  if (size === "compact") return inch - SIZE_BOUNDS.compactMax;
  if (size === "grand") return SIZE_BOUNDS.grandMin - inch;
  return inch <= SIZE_BOUNDS.compactMax ? SIZE_BOUNDS.compactMax + 0.01 - inch : inch - (SIZE_BOUNDS.grandMin - 0.01);
}

export const SIZE_LABELS: Record<SizePref, string> = { compact: "compact", standard: "standard", grand: "grand écran", pliable: "pliable" };

/** Libellés des bornes pour l'interface (mêmes valeurs que SIZE_BOUNDS). */
export const SIZE_HELP: Record<SizePref, string> = {
  compact: "Écran de 6,3″ ou moins, s'utilise à une main.",
  standard: "Écran de plus de 6,3″ et de moins de 6,7″ : le bon compromis.",
  grand: "Écran de 6,7″ ou plus, idéal pour les vidéos et les jeux.",
  pliable: "Se déplie en grand écran ou se replie en clapet.",
};
