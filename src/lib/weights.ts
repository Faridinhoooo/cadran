// Pondérations PROVISOIRES du moteur de recommandation, regroupées ici pour être ajustées plus tard
// (simulations de profils clients, catalogue et prix finalisés). Aucune autre valeur de pondération ne doit
// être ajoutée ailleurs : modifier ce fichier suffit à recalibrer le classement.

/** Poids des priorités selon leur rang (1, 2 ou 3 priorités choisies). Chaque ligne somme à 1. */
export const PRIORITY_RANK_WEIGHTS: Record<1 | 2 | 3, number[]> = {
  1: [1],
  2: [0.65, 0.35],
  3: [0.5, 0.3, 0.2],
};

/** Usages cochés (question 3) : préférence, moins forte que les priorités. */
export const USAGES_WEIGHT = 0.25;

/** « Plutôt iPhone » / « Plutôt Android » : simple bonus, n'exclut aucun modèle. */
export const OS_PREFERENCE_BONUS = 0.12;

/** Bonus « exploite bien le budget » (sauf si la priorité n°1 est le prix). */
export const BUDGET_USE_WEIGHT = 0.38;

/** Profil (taille d'écran, intensité d'usage, durée de conservation) : critère complémentaire. */
export const PROFILE_WEIGHT = 0.35;

/**
 * Emplacement réservé aux sources de tests indépendants, NON BRANCHÉES pour l'instant.
 * - Geekbench : mesures de puissance (critères fluidité et jeux).
 * - EPREL : endurance de la batterie, classe de résistance aux chutes, années de mises à jour (critères autonomie, résistance, durée).
 * - Testseek : note GLOBALE agrégée uniquement ; elle ne sera jamais répartie en notes par critère.
 * Règles : une source absente ne crée aucune note, une donnée inconnue n'avantage aucun modèle et ne valide aucune exigence.
 */
export const INDEPENDENT_SOURCES = {
  geekbench: { active: false, criteria: ["fluidite", "jeux"] },
  eprel: { active: false, criteria: ["autonomie", "resistance", "longevite"] },
  testseek: { active: false, criteria: [] as string[], globalOnly: true, weight: 0 },
} as const;
