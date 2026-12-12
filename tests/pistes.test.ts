// Écran « où chercher » : aucun prix inventé, critères du visiteur respectés, liens réglés sur le budget.
import { describe, expect, it } from "vitest";
import { budgetSearchLinks, catalogLeads, segmentsForBudget, type LeadInput } from "../src/lib/pistes";
import type { Answers } from "../src/lib/engine";

const ask = (p: Partial<Answers> = {}): Answers => ({ budget: 200, conditions: ["neuf", "reconditionne", "occasion"], priorities: ["prix"], os: "any", ...p });
const lead = (id: string, p: Partial<LeadInput> = {}): LeadInput => ({
  id, brand_id: id.split("-")[0], os: "android", form_factor: "barre", net5g: null, release_date: "2026-01-01",
  specs: { chip_score: 20 }, minNew: null, minRefurb: null, priceNote: null, storages: [128], ...p,
});

describe("Modèles proposés sans prix", () => {
  it("garde seulement l'entrée de gamme pour un petit budget", () => {
    expect(segmentsForBudget(200)).toEqual(["entree"]);
    const out = catalogLeads([lead("redmi-15c"), lead("samsung-s26", { specs: { chip_score: 90 } }), lead("poco-x"), lead("moto-inconnu", { specs: {} })], ask());
    expect(out.map((m) => m.id)).toEqual(["redmi-15c", "poco-x"]);
  });

  it("n'ajoute jamais un modèle qui a déjà un prix (vérifié ou ancien)", () => {
    const out = catalogLeads([lead("a-1", { minNew: 259 }), lead("b-1", { minRefurb: 150 }), lead("c-1", { priceNote: { price: 180 } }), lead("d-1")], ask());
    expect(out.map((m) => m.id)).toEqual(["d-1"]);
  });

  it("respecte système, marques, 5G et stockage (une donnée inconnue ne valide rien)", () => {
    const models = [
      lead("apple-se", { os: "ios" }), lead("redmi-a5", { net5g: "non" }), lead("redmi-17", { net5g: "oui", storages: [64] }),
      lead("samsung-a06", { net5g: "oui", storages: [128] }), lead("realme-n", { net5g: null }),
    ];
    expect(catalogLeads(models, ask({ os: "ios" })).map((m) => m.id)).toEqual(["apple-se"]);
    expect(catalogLeads(models, ask({ need5g: true, minStorage: 128 })).map((m) => m.id)).toEqual(["samsung-a06"]);
    expect(catalogLeads(models, ask({ includeBrands: ["redmi"] })).map((m) => m.brand_id)).toEqual(["redmi", "redmi"]);
    expect(catalogLeads(models, ask({ excludeBrands: ["redmi"], os: "android" })).map((m) => m.id)).toEqual(["samsung-a06", "realme-n"]);
  });

  it("varie les marques puis complète, les plus récents d'abord, 6 au plus", () => {
    const models = [
      lead("redmi-1", { release_date: "2026-06-01" }), lead("redmi-2", { release_date: "2026-05-01" }), lead("redmi-3", { release_date: "2026-04-01" }),
      lead("poco-1", { release_date: "2025-01-01" }), lead("samsung-1", { release_date: "2026-02-01" }),
    ];
    expect(catalogLeads(models, ask(), 4).map((m) => m.id)).toEqual(["redmi-1", "samsung-1", "poco-1", "redmi-2"]);
  });
});

describe("Recherches réglées sur le budget", () => {
  const name = (id: string) => ({ redmi: "REDMI", samsung: "Samsung" })[id] ?? id;

  it("une recherche par état accepté, budget en plafond quand le site le permet", () => {
    const links = budgetSearchLinks(ask(), name);
    expect(links.map((l) => l.id)).toEqual(["google", "backmarket", "leboncoin", "ebay"]);
    expect(links.find((l) => l.id === "leboncoin")!.url).toContain("price=0-200");
    expect(links.find((l) => l.id === "ebay")!.url).toContain("_udhi=200");
    expect(decodeURIComponent(links.find((l) => l.id === "google")!.url)).toContain("smartphone moins de 200 €");
  });

  it("suit les réponses : neuf seul, iPhone, marques choisies", () => {
    expect(budgetSearchLinks(ask({ conditions: ["neuf"] }), name).map((l) => l.id)).toEqual(["google"]);
    expect(decodeURIComponent(budgetSearchLinks(ask({ os: "ios" }), name)[0].url)).toContain("iPhone moins de 200 €");
    expect(decodeURIComponent(budgetSearchLinks(ask({ includeBrands: ["redmi", "samsung"] }), name)[0].url)).toContain("REDMI ou Samsung moins de 200 €");
  });
});
