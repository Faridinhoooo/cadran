// Noms de puces normalisés (« Chipset MediaTek Dimensity 7050 », « Snapdragon 8 génération 2 », « 8S 3e gén. »…)
// et indice PickJust de puissance (data/sources/chip-scores.json).

/** Nom de puce lisible et comparable, ou null si le libellé ne désigne pas une puce identifiable. */
export function normalizeChip(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.normalize("NFKC").replace(/[\u{FE0F}\u{2122}\u{00AE}]/gu, "").replace(/\s+/g, " ").trim();
  s = s
    .replace(/^(?:5G |8 cœurs |Chipset |Processeur |Puce |Plateforme mobile |haut de gamme |Puce haut de gamme )+/gi, "")
    .replace(/\b(?:Qualcomm|MediaTek)\s+/gi, "")
    .replace(/\s*(?:Mobile Platform|Mobile|Chipset| en \d+ ?nm|\(SDM ?\d+G?\)|5G)\s*$/gi, "")
    .replace(/Dimensit[ée]/gi, "Dimensity")
    .replace(/Snapdragon(?=\d)/i, "Snapdragon ")
    .replace(/Dimensity (\d) (\d{3})/i, "Dimensity $1$2")
    .replace(/(\d) ?Gen ?(\d)/i, "$1 Gen $2")
    .replace(/(\d)\s*g[ée]n[ée]ration\s*(\d)/i, "$1 Gen $2")
    .replace(/(\d)([sS+]?) (\d)(?:e|re) g[ée]n\.?/i, (_m, a, b, c) => `${a}${b.toLowerCase()} Gen ${c}`)
    .replace(/ Energy$/i, "-Energy")
    .replace(/(\d) de (\d)(?:re|e) g[ée]n[ée]ration/i, "$1 Gen $2")
    .replace(/Gen(\d)/i, "Gen $1")
    .replace(/\bSUPER\b/, "Super")
    .replace(/\bMAX\b/, "Max")
    .replace(/MediaTek 6833|^6833$/i, "Dimensity 700")
    .trim();
  if (/^MT6765/i.test(s)) s = "Helio G37";
  if (!/snapdragon|dimensity|helio|exynos|tensor|unisoc|^a\d{2}|qcm\d/i.test(s)) return null;
  if (/^snapdragon$/i.test(s)) return null;
  return s;
}

export type ChipScores = Record<string, number>;

/** Mesures publiées (AnTuTu v11, milliers de points) : [total, GPU, source]. Voir data/sources/chip-scores.json. */
export type ChipMeasures = Record<string, [total: number, gpu: number, source: string]>;

const clamp = (n: number) => Math.max(1, Math.min(100, Math.round(n)));
/** Indice général 0–100 : score AnTuTu total, échelle logarithmique (200 000 pts → 0, 4,2 millions → 100). */
export const generalIndex = (totalK: number) => clamp((100 * Math.log(totalK / 200)) / Math.log(21));
/** Indice jeux 0–100 : score GPU, échelle logarithmique (20 000 pts → 0, 1,6 million → 100). */
export const gamingIndex = (gpuK: number) => clamp((100 * Math.log(gpuK / 20)) / Math.log(80));

/** Tables d'indices (général et jeux) à partir du fichier de mesures. */
export function chipIndexes(file: { mesures: ChipMeasures }): { general: ChipScores; gaming: ChipScores } {
  const general: ChipScores = {}, gaming: ChipScores = {};
  for (const [k, [t, g]] of Object.entries(file.mesures)) {
    general[k] = generalIndex(t);
    gaming[k] = gamingIndex(g);
  }
  return { general, gaming };
}

/** Indice 0–100 d'une puce, ou null si elle n'est pas classée. */
export function chipScore(raw: unknown, scores: ChipScores): number | null {
  const n = normalizeChip(raw);
  if (!n) return null;
  // « Snapdragon 8 Elite for Galaxy » : nom commercial Samsung, même puce que la clé canonique du barème (affichage inchangé).
  for (const k of [n, n.replace(/ for Galaxy$/i, "")]) {
    if (scores[k] !== undefined) return scores[k];
    const lower = Object.entries(scores).find(([s]) => s.toLowerCase() === k.toLowerCase());
    if (lower) return lower[1];
  }
  return null;
}

/** Niveau 1–5 déduit de l'indice (utilisé par le classement « jeux » et « usage intensif »). */
export function tierFromScore(score: number): number {
  return score >= 85 ? 5 : score >= 65 ? 4 : score >= 45 ? 3 : score >= 28 ? 2 : 1;
}

export type Segment = "entree" | "milieu" | "haut";
export const SEGMENT_LABELS: Record<Segment, string> = { entree: "Entrée de gamme", milieu: "Milieu de gamme", haut: "Haut de gamme" };

/**
 * Gamme d'un téléphone d'après l'indice de puissance de sa puce : entrée (< 28), milieu (28 à 64), haut (65 et plus).
 * Null si la puce n'est pas classée.
 */
export function segmentOf(specs: Record<string, unknown>): Segment | null {
  const sc = typeof specs.chip_score === "number" ? specs.chip_score : null;
  if (sc === null) return null;
  return sc >= 65 ? "haut" : sc >= 28 ? "milieu" : "entree";
}
