import data from "../../data/sources/defauts-tests.json";

/** Point faible cité par au moins un test publié, reformulé, avec ses sources. */
export type TestFlaw = { aspect?: "photo" | "video"; texte: string; sources: { source: string; url: string }[] };

const models = (data as { models: Record<string, TestFlaw[]> }).models;

/** Défauts relevés par les tests pour un modèle (trois au plus, ceux cités par le plus de tests d'abord). */
export function testFlaws(id: string): TestFlaw[] {
  return [...(models[id] ?? [])]
    .filter((f) => f.texte && f.sources?.length)
    .sort((a, b) => b.sources.length - a.sources.length)
    .slice(0, 3);
}
