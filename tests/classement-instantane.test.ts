// Instantané du classement (catalogue figé au 19-12-2026), mis à jour à l'étape 2 du chantier « pertinence ».
// Ce test ne dit pas ce qui est juste : il enregistre ce que le moteur produit, pour que chaque changement de podium
// ou de texte soit visible et voulu. Règles attendues : classement-regles.test.ts et classement-etape2.test.ts.
// L'instantané initial (4.20.22) est conservé hors du dépôt, avec le bilan avant/après de l'étape 2.
// Mettre à jour volontairement : npx vitest run tests/classement-instantane.test.ts -u
import { describe, expect, it } from "vitest";
import { trace } from "../scripts/diagnostic/trace";
import { CAS, FIGE, poolOf } from "./fixtures/classement/profils";

describe("Instantané du classement — cas A à G", () => {
  for (const c of CAS) {
    it(c.id, () => {
      const t = trace(c.answers, poolOf(c), FIGE, { counterfactual: false });
      expect({
        entonnoir: Object.fromEntries(Object.entries(t.funnel).filter(([, v]) => v > 0)),
        classement: t.contributions.slice(0, 5).map((r) => `${r.name} · ${r.total} € · ${r.score}`),
        podium: t.podium.map((p) => ({ nom: p.name, prix: p.total ?? p.shown, accroche: p.lead, versus: p.versus, derriere: p.behind, compromis: p.tradeoff, sousCarte: p.points })),
        pistes: t.leads.map((l) => l.name),
      }).toMatchSnapshot();
    });
  }
});
