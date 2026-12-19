// Étiquette de rang d'une carte : un rang n'est affiché que pour un vrai classement (offres vérifiées). Des pistes sans
// prix vérifié ne sont jamais présentées comme « meilleur choix » ou « Top 2 ».
export type RankLabel = { kind: "piste" } | { kind: "meilleur" } | { kind: "top"; n: number };

export function rankLabel(index: number, unranked: boolean): RankLabel {
  if (unranked) return { kind: "piste" };
  return index === 0 ? { kind: "meilleur" } : { kind: "top", n: index + 1 };
}

export const RANK_TEXT = { piste: "Piste à vérifier", meilleur: "Notre meilleur choix", top: "Top" } as const;
