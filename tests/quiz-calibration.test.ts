import { expect, it } from "vitest";
import { offer, phoneA, TODAY } from "./fixtures";
import { topChoices, type Answers } from "../src/lib/engine";
import { rankProfiles } from "../src/lib/advice";
import { parseAnswers, toParams } from "../src/lib/answers";
import { catalogLeads } from "../src/lib/pistes";
import { testNotes } from "../src/lib/test-notes";

const base: Answers = { budget: 400, conditions: ["neuf"], priorities: ["photo"], os: "any" };

it("préfère le coût confirmé du même modèle même si le prix hors frais est inférieur", () => {
  const x = { ...phoneA, configs: [{ ...phoneA.configs[0], offers: [
    offer({ id: "incomplet", price: 250, shipping: null }),
    offer({ id: "total", price: 300, shipping: 10 }),
  ] }] };
  expect(topChoices({ ...base, priorities: ["prix"] }, [x], TODAY)[0].total).toBe(310);
  expect(topChoices({ ...base, budget: 290 }, [x], TODAY)[0].total).toBeNull();
});

it("privilégie la stabilisation à la demande avec ou sans prix", () => {
  const pool = [false, true].map(ois => ({ ...phoneA, id: String(ois), specs: { video: ois ? "4K 30 fps" : "4K 60 fps", ois } }));
  for (const preferOis of [true, false]) {
    const a: Answers = { ...base, priorities: ["video"], preferOis };
    expect(topChoices(a, pool, TODAY)[0].model.id).toBe(String(preferOis));
    expect(rankProfiles(pool, a, TODAY)[0].id).toBe(String(preferOis));
  }
});

it("le zoom peut départager un téléobjectif et un modèle stabilisé", () => {
  const pool = [false, true].map(ois => ({ ...phoneA, id: String(ois), specs: { optical_zoom: ois ? 1 : 2, ois } }));
  expect(rankProfiles(pool, base, TODAY)[0].id).toBe("true");
  expect(rankProfiles(pool, { ...base, preferZoom: true }, TODAY)[0].id).toBe("false");
});

it("les options de prise de vue restent liées à leurs priorités", () => {
  const params = toParams({ ...base, preferZoom: true, preferOis: true });
  expect(parseAnswers(Object.fromEntries(params))?.preferZoom).toBe(true);
  expect(params.has("ois")).toBe(false);
});

it("les anciens modèles sans prix restent des pistes de seconde main sous conditions", () => {
  const m = { ...phoneA, os: "ios" as const, minNew: null, minRefurb: null, storages: [128], priceNote: null, release_date: "2021-09-01", specs: { chip_score: 70 } };
  const a: Answers = { ...base, os: "ios", budget: 250, conditions: ["occasion"] };
  expect(catalogLeads([m], a, 3, TODAY)).toEqual([m]);
  expect(catalogLeads([m], { ...a, conditions: ["neuf"] }, 3, TODAY)).toEqual([]);
  expect(catalogLeads([m], { ...a, minStorage: 256 }, 3, TODAY)).toEqual([]);
  expect(catalogLeads([m], { ...a, budget: 100 }, 3, TODAY)).toEqual([]);
});

it("ne transfère pas un essai à une autre variante", () => {
  expect(testNotes("apple-iphone-14-pro", ["video"])).toHaveLength(2);
  expect(testNotes("apple-iphone-14", ["video"])).toEqual([]);
});
