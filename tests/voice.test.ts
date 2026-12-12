// Recherche vocale : la phrase dite produit les mêmes réponses que le questionnaire, sans rien inventer.
import { describe, expect, it } from "vitest";
import brandsJson from "../data/sources/brands.json";
import { parseSpoken, wordsToDigits, normalizeSpoken, type VoiceBrand } from "../src/lib/voice";
import { parseAnswers, toParams } from "../src/lib/answers";

const raw = brandsJson as unknown as VoiceBrand[] | { brands: VoiceBrand[] };
const brands: VoiceBrand[] = Array.isArray(raw) ? raw : raw.brands;
const say = (s: string) => parseSpoken(s, brands);

describe("Budget", () => {
  it.each([
    ["Je veux un téléphone avec une bonne batterie, un bon appareil photo, moins de 400 €", 400],
    ["moins de 400 euros", 400],
    ["un budget de 1 200 €", 1200],
    ["jusqu'à 327,50 €", 327.5],
    ["entre 300 et 500 euros", 500],
    ["quatre cents euros maximum", 400],
    ["mille deux cents euros", 1200],
    ["quatre-vingt-dix-neuf euros", 99],
    ["pas plus de 250 balles", 250],
    ["un téléphone à 600", 600],
    ["budget max 900", 900],
  ])("« %s » → %d €", (phrase, budget) => {
    expect(say(phrase).answers?.budget).toBe(budget);
  });

  it("ne prend jamais un stockage, une taille ou un âge pour un budget", () => {
    for (const p of ["un téléphone 5G avec 256 Go", "écran de 6,1 pouces", "pour mon fils de 12 ans", "une batterie de 5000 mAh"]) {
      const r = say(p);
      expect(r.answers).toBeNull();
      expect(r.budgetIssue).toMatch(/pas entendu de budget/);
    }
  });

  it("refuse un budget hors limites avec un message", () => {
    const r = say("moins de 30 euros");
    expect(r.answers).toBeNull();
    expect(r.budgetIssue).toMatch(/entre 50 € et 5/);
  });

  it("garde « neuf » quand il veut dire neuf, et le convertit dans « neuf cents »", () => {
    expect(wordsToDigits(normalizeSpoken("un téléphone neuf"))).toBe("un telephone neuf");
    const r = say("neuf cents euros");
    expect(r.answers?.budget).toBe(900);
    expect(r.partial.conditions).toBeUndefined();
  });
});

describe("Priorités, état, marques", () => {
  it("phrase d'exemple : batterie puis photo, rien d'autre d'inventé", () => {
    const r = say("Je veux un téléphone avec une bonne batterie, un bon appareil photo, moins de 400 €");
    expect(r.answers).toMatchObject({ budget: 400, priorities: ["autonomie", "photo"], os: "any", conditions: ["neuf", "reconditionne", "occasion"] });
    expect(r.answers?.need5g).toBe(false);
    expect(r.answers?.includeBrands).toEqual([]);
    expect(r.answers?.size).toBeNull();
  });

  it("garde l'ordre dit et 3 priorités au plus", () => {
    expect(say("un bel écran, fluide, pour les jeux et les photos, 700 €").answers?.priorities).toEqual(["ecran", "fluidite", "jeux"]);
  });

  it("distingue batterie qui tient longtemps et téléphone à garder longtemps", () => {
    expect(say("une batterie qui tient longtemps, 300 €").answers?.priorities).toEqual(["autonomie"]);
    expect(say("un téléphone qui dure longtemps, 300 €").answers?.priorities).toEqual(["longevite"]);
  });

  it("regarder des vidéos est un usage, filmer est une priorité", () => {
    const r = say("pour regarder des vidéos et filmer mes enfants, 500 €");
    expect(r.answers?.usages).toContain("media");
    expect(r.answers?.priorities).toEqual(["video"]);
  });

  it("état : neuf, reconditionné, pas forcément neuf", () => {
    expect(say("un reconditionné à 300 €").answers?.conditions).toEqual(["reconditionne"]);
    expect(say("neuf, 300 €").answers?.conditions).toEqual(["neuf"]);
    expect(say("pas forcément neuf, 300 €").answers?.conditions).toEqual(["reconditionne", "occasion"]);
    expect(say("remis à neuf, 300 €").answers?.conditions).toEqual(["reconditionne"]);
    expect(say("neuf ou reconditionné, 300 €").answers?.conditions).toEqual(["neuf", "reconditionne"]);
    expect(say("peu importe l'état, 300 €").answers?.conditions).toEqual(["neuf", "reconditionne", "occasion"]);
  });

  it("marques : inclure, exclure, marque mère avec ses sous-marques", () => {
    expect(say("un Samsung à 500 €").answers?.includeBrands).toEqual(["samsung"]);
    expect(say("pas de Samsung, 500 €").answers?.excludeBrands).toEqual(["samsung"]);
    expect(say("un Xiaomi à 300 €").answers?.includeBrands?.sort()).toEqual(["poco", "redmi", "xiaomi"]);
    expect(say("un Pixel à 600 €").answers?.includeBrands).toEqual(["google"]);
  });

  it("iPhone, Android, plutôt iPhone, pas d'iPhone", () => {
    expect(say("un iPhone à 600 €").answers?.os).toBe("ios");
    expect(say("pas d'iPhone, 600 €").answers?.os).toBe("android");
    expect(say("plutôt un iPhone, 600 €").answers).toMatchObject({ os: "ios" });
    expect(say("plutôt Android, 600 €").answers?.os).toBe("android");
    expect(say("un Samsung ou un iPhone, 600 €").answers).toMatchObject({ os: "any", includeBrands: expect.arrayContaining(["samsung", "apple"]) });
  });

  it("exigences seulement si elles sont dites", () => {
    const r = say("compact, étanche, 5G, 256 Go et recharge sans fil, 800 €");
    expect(r.answers).toMatchObject({ size: "compact", needWater: true, need5g: true, minStorage: 256, needWireless: true, esim: false, needDualSim: false });
  });

  it("produit une URL de résultats relue à l'identique", () => {
    const a = say("un Samsung pas cher avec une bonne batterie, reconditionné, moins de 350 €").answers!;
    expect(parseAnswers(Object.fromEntries(toParams(a)))).toMatchObject({
      budget: 350, conditions: ["reconditionne"], includeBrands: ["samsung"], priorities: a.priorities,
    });
  });
});
