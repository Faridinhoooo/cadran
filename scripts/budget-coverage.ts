// Couverture réelle des budgets avec le moteur de recommandation (offres fiables seulement), pour le filtre de
// publication en vigueur. Lecture seule. Exemple d'aperçu de l'étape C en local :
//   CATALOG_PUBLICATION_FILTER=conditions_remplies NODE_OPTIONS=--conditions=react-server npx tsx scripts/budget-coverage.ts
import { allModels, candidates } from "../src/lib/queries";
import { catalogPolicy } from "../src/lib/catalog-policy";
import { admissibleEntries, topChoices, type Answers } from "../src/lib/engine";

const BUDGETS = [150, 200, 250, 300, 350, 400, 500, 600, 800, 1000, 1500];
const today = new Date();
const models = candidates();
console.log(`Filtre « ${catalogPolicy().publicationFilter} » : ${allModels().length} fiches visibles, ${models.length} avec des offres`);
for (const budget of BUDGETS) {
  const cells = (["neuf", "tous"] as const).map((k) => {
    const a: Answers = { budget, conditions: k === "neuf" ? ["neuf"] : ["neuf", "reconditionne"], priorities: ["prix"], os: "any" };
    const n = new Set(admissibleEntries(a, models, today).map((e) => e.model.id)).size;
    const top = topChoices(a, models, today).map((c) => `${c.model.name} ${c.shown} €`);
    return `${k === "neuf" ? "neuf" : "neuf + reconditionné"} : ${n} modèle(s), top ${top.length}${top.length ? ` (${top.join(", ")})` : ""}`;
  });
  console.log(`${String(budget).padStart(5)} € | ${cells.join(" | ")}`);
}
