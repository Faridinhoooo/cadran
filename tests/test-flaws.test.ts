import { describe, expect, it } from "vitest";
import data from "../data/sources/defauts-tests.json";
import { testFlaws } from "../src/lib/test-flaws";

describe("défauts relevés par les tests", () => {
  const models = (data as { models: Record<string, { texte: string; sources: { source: string; url: string }[] }[]> }).models;
  it("chaque défaut est court, sourcé par un lien et ne recopie pas une phrase entière", () => {
    for (const [id, list] of Object.entries(models)) for (const f of list) {
      expect(f.texte.length, id).toBeLessThanOrEqual(70);
      expect(f.sources.length, id).toBeGreaterThan(0);
      for (const s of f.sources) expect(s.url, id).toMatch(/^https?:\/\//);
    }
  });
  it("trois défauts au plus par fiche, les plus cités d'abord", () => {
    for (const id of Object.keys(models)) {
      const l = testFlaws(id);
      expect(l.length).toBeLessThanOrEqual(3);
      for (let i = 1; i < l.length; i++) expect(l[i - 1].sources.length).toBeGreaterThanOrEqual(l[i].sources.length);
    }
  });
});
