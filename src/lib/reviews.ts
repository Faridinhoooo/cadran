// Avis des tests publiés (presse spécialisée) : verdict par aspect, calculé à partir des niveaux attribués par source.
// Données : data/sources/reviews.json → table press_reviews. Un avis de testeur n'est pas une mesure : il est affiché
// comme tel et ne fait que corriger le classement fondé sur l'équipement annoncé et les mesures officielles.

export type Aspect = "photo" | "video" | "autonomie";
export type Level = "tres_bon" | "correct" | "faible";
export type Verdict = Level | "partage";

export interface ReviewSource { source: string; url: string; photo?: Level; video?: Level; autonomie?: Level }
export interface AspectReview { verdict: Verdict; count: number; sources: { source: string; url: string; level: Level }[] }
export type PressReviews = Partial<Record<Aspect, AspectReview>>;

export const ASPECTS: Aspect[] = ["photo", "video", "autonomie"];
const RANK: Record<Level, number> = { faible: 0, correct: 1, tres_bon: 2 };
const LEVELS: Level[] = ["faible", "correct", "tres_bon"];

/**
 * Verdict d'un aspect : au moins deux tests ; la majorité absolue l'emporte ; sinon, si deux tests sont à deux niveaux
 * d'écart (très bon contre faible), « avis partagés » ; sinon le niveau le plus prudent.
 */
export function verdictOf(levels: Level[]): Verdict | null {
  if (levels.length < 2) return null;
  for (const l of LEVELS) if (levels.filter((x) => x === l).length * 2 > levels.length) return l;
  const ranks = levels.map((l) => RANK[l]);
  if (Math.max(...ranks) - Math.min(...ranks) >= 2) return "partage";
  return LEVELS[Math.min(...ranks)];
}

export function summarize(sources: ReviewSource[]): PressReviews {
  const out: PressReviews = {};
  for (const a of ASPECTS) {
    // Un média peut avoir plusieurs pages de test, notamment pour la batterie.
    const publishers = new Set<string>();
    const pages = new Set<string>();
    const rated: AspectReview["sources"] = [];
    for (const { source, url, [a]: level } of sources) {
      if (!level) continue;
      const publisher = source.split(" · ")[0].trim().toLowerCase().replace(/’/g, "'");
      const page = url.split("#")[0].replace(/\/$/, "");
      if (publishers.has(publisher) || pages.has(page)) continue;
      publishers.add(publisher);
      pages.add(page);
      rated.push({ source, url, level });
    }
    const v = verdictOf(rated.map((r) => r.level));
    if (v) out[a] = { verdict: v, count: rated.length, sources: rated };
  }
  return out;
}

/** Correction du classement : +1 très bon, 0 correct / avis partagés / pas de test, −1 faible. */
export function reviewSign(v: Verdict | null | undefined): -1 | 0 | 1 {
  return v === "tres_bon" ? 1 : v === "faible" ? -1 : 0;
}

const LABEL: Record<Verdict, { m: string; f: string }> = {
  tres_bon: { m: "très bon", f: "très bonne" }, correct: { m: "correct", f: "correcte" }, faible: { m: "faible", f: "faible" }, partage: { m: "avis partagés", f: "avis partagés" },
};
/** « photo très bonne », « autonomie faible », « vidéo : avis partagés » */
export function aspectPhrase(a: Aspect, v: Verdict): string {
  const name = a === "video" ? "vidéo" : a;
  return v === "partage" ? `${name} : avis partagés` : `${name} ${LABEL[v].f}`;
}
export function verdictLabel(v: Verdict): string {
  return v === "partage" ? "Avis partagés" : LABEL[v].m.charAt(0).toUpperCase() + LABEL[v].m.slice(1);
}
