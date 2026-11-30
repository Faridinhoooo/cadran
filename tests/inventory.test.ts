// Inventaire France 2018-2026 : périmètre, marques exclues, preuves de présence, variantes distinctes.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { releaseLabel } from "../src/lib/format";

const inv = JSON.parse(readFileSync("data/sources/fr-inventory.json", "utf8")) as {
  models: { brand: string; name: string; year: number; frStatus: string; presence: string; frSource: string }[];
};
const excluded: string[] = JSON.parse(readFileSync("data/sources/brand-policy.json", "utf8")).excluded;
const brands = new Set((JSON.parse(readFileSync("data/sources/brands.json", "utf8")).brands as { id: string }[]).map((b) => b.id));
const STRONG = ["Prélèvement ANFR", "Catalogue constructeur France", "Distribution française documentée", "Offre ou lancement en France publié", "Fiche distributeur en France", "Commercialisation en France mentionnée"];

describe("Inventaire France", () => {
  it("reste dans le périmètre : sorties depuis 2023, aucune marque exclue, marque connue", () => {
    for (const m of inv.models) {
      expect(m.year).toBeGreaterThanOrEqual(2023);
      expect(excluded).not.toContain(m.brand);
      expect(brands.has(m.brand), m.brand).toBe(true);
    }
  });
  it("chaque modèle a un lien de preuve ; « confirmé » seulement avec une preuve forte", () => {
    for (const m of inv.models) {
      expect(m.frSource).toMatch(/^https:\/\//);
      expect(m.frStatus).toBe(STRONG.includes(m.presence) ? "confirme" : "a_verifier");
    }
  });
  it("ne fusionne pas les variantes (Pro, Pro Max, Air…) et ne crée aucun doublon", () => {
    const names = inv.models.map((m) => m.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("poco x8 pro max");
    expect(names).not.toContain("poco x8 pro");
  });
  it("une année seule s'affiche sans jour ni mois inventés", () => {
    expect(releaseLabel({ release_date: "2024", release_scope: "monde" }).date).toBe("2024");
  });
});
