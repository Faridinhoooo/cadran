// Règles attendues du classement (étape 1 du chantier « pertinence du moteur »).
//
// Deux sortes de tests, volontairement séparés du simple instantané (classement-instantane.test.ts) :
//  - it(...)       : règle respectée (depuis 4.20.22, ou corrigée à l'étape 2 : bloc « Constats corrigés »), à garder verte ;
//  - it.fails(...) : règle encore VIOLÉE (constat du diagnostic). Vitest attend l'échec : le test passe tant
//                    que le défaut existe. Quand une correction le résout, Vitest le signale : remplacer it.fails par it.
// Données : catalogue réel figé au 19-12-2026 et téléphones « fictif-… » (tests/fixtures/classement/profils.ts).
import { describe, expect, it } from "vitest";
import { effectiveWeights, formatMatches, isFresh, profileFit, rank, rawMetric, scoreEntries, topChoices, type Answers, type Entry } from "../src/lib/engine";
import { explainChoices } from "../src/lib/explain";
import { contributions, offerStatus, podiumPool, trace } from "../scripts/diagnostic/trace";
import { CAS, FIGE, POOL_A, POOL_G_SANS_PREMIUM, ANCIEN_HAUT_SOLDE, COUTEUX_FAIBLE, catalogueFige, fictif, poolOf } from "./fixtures/classement/profils";

const entry = (m: ReturnType<typeof fictif>): Entry => ({ model: m, config: m.configs[0], offer: m.configs[0].offers[0], total: m.configs[0].offers[0].price });
const names = (a: Answers, pool = catalogueFige()) => topChoices(a, pool, FIGE).map((c) => c.model.id);
const scoreOf = (a: Answers, pool: ReturnType<typeof fictif>[], id: string) => rank(a, pool.map(entry), FIGE).find((x) => x.e.model.id === id)!.score;
const base: Answers = { budget: 1000, conditions: ["neuf"], priorities: ["photo"], os: "android" };
const jumeau = (id: string, price: number, extra: Record<string, unknown> = {}, autonomy_h = 50) =>
  fictif({ id, price, autonomy_h, specs: { chip_score: 60, chip_tier: 3, refresh_hz: 120, ram_gb: 8, battery_mah: 5000, screen_in: 6.5, optical_zoom: 1, ois: true, cameras: "50 Mpx principal", video: "4K à 30 i/s", ...extra } });

describe("Garde-fous respectés", () => {
  it("aucune carte du podium ne dépasse le budget et le système imposé est respecté", () => {
    for (const c of CAS) for (const p of topChoices(c.answers, poolOf(c), FIGE)) {
      expect(p.total ?? p.shown, c.id).toBeLessThanOrEqual(c.answers.budget);
      if (c.answers.os !== "any") expect(p.model.os, c.id).toBe(c.answers.os);
    }
  });

  it("la trace est fidèle au moteur : contributions recalculées = score de rank(), exclusions = entonnoir", () => {
    for (const c of CAS) {
      const t = trace(c.answers, poolOf(c), FIGE, { counterfactual: false });
      for (const row of t.contributions) expect(Math.abs(row.ecartScore), `${c.id} ${row.name}`).toBeLessThan(0.002);
      const counts: Record<string, number> = {};
      for (const m of poolOf(c)) for (const cfg of m.configs) for (const o of cfg.offers) { const s = offerStatus(m, cfg, o, c.answers, FIGE); counts[s] = (counts[s] ?? 0) + 1; }
      for (const [k, v] of Object.entries(t.funnel)) if (k !== "total") expect(counts[k] ?? 0, `${c.id} ${k}`).toBe(v);
    }
  });

  it("rejouer le même profil donne le même podium (P22 = P01)", () => {
    const p01 = CAS.find((c) => c.id === "E-400")!;
    expect(names(p01.answers)).toEqual(names({ ...p01.answers }));
    // Étape 2 : A27 devant A17 (équipement photo identique, puce de gamme 3 contre 2) ; en 4.20.22 l'ordre inverse
    // venait de la normalisation min–max sur les seuls candidats.
    expect(names(p01.answers)).toEqual(["redmi-note-17-pro-5g", "samsung-galaxy-a27-5g", "samsung-galaxy-a17"]);
  });

  it("prix en priorité principale : podium trié par prix croissant", () => {
    const tot = topChoices({ ...base, priorities: ["prix", "autonomie"], usage: "intensif" }, POOL_A, FIGE).map((c) => c.total!);
    expect(tot).toEqual([...tot].sort((x, y) => x - y));
  });

  it("un téléphone coûteux et faible ne passe pas devant des modèles meilleurs et moins chers", () => {
    const a = CAS.find((c) => c.id === "G-couteux-faible")!.answers;
    expect(names(a, [...POOL_G_SANS_PREMIUM, ANCIEN_HAUT_SOLDE, COUTEUX_FAIBLE])).not.toContain("fictif-couteux-faible");
  });

  it("tests réels divergents à équipement identique : le mieux testé passe devant", () => {
    const c = CAS.find((x) => x.id === "F-divergent")!;
    expect(names(c.answers, poolOf(c))[0]).toBe("fictif-photo-teste-bon");
  });

  it("avis partagés = aucun test : ni bonus ni pénalité", () => {
    const c = CAS.find((x) => x.id === "F-contradictoire")!;
    const rows = contributions(c.answers, podiumPool(c.answers, poolOf(c), FIGE), FIGE).rows;
    expect(rows[0].score).toBe(rows[1].score);
  });

  it("fraîcheur : une offre manuelle relevée le 17-12 à 05 h 38 sort du classement après 3 jours", () => {
    const a17 = catalogueFige().find((m) => m.id === "samsung-galaxy-a17")!.configs.flatMap((c) => c.offers).find((o) => o.price === 199)!;
    expect(isFresh(a17, FIGE)).toBe(true);
    expect(isFresh(a17, new Date("2026-12-20T06:00:00Z"))).toBe(false);
  });
});

describe("Constats du diagnostic 4.20.22 (it = corrigé à l'étape 2, it.fails = encore à corriger)", () => {
  it("sans priorité « prix », le prix ne rapporte aucun point (usage léger)", () => {
    const pool = [jumeau("fictif-cher", 900), jumeau("fictif-pas-cher", 300)];
    const a: Answers = { ...base, usage: "leger" };
    expect(scoreOf(a, pool, "fictif-pas-cher")).toBe(scoreOf(a, pool, "fictif-cher"));
  });

  it("sans priorité « prix », le prix ne rapporte aucun point (usage « appels » coché)", () => {
    const pool = [jumeau("fictif-cher", 900), jumeau("fictif-pas-cher", 300)];
    const a: Answers = { ...base, usages: ["appels"] };
    expect(scoreOf(a, pool, "fictif-pas-cher")).toBe(scoreOf(a, pool, "fictif-cher"));
  });

  it("à autonomie mesurée égale, la capacité en mAh ne départage pas (batterie comptée une seule fois)", () => {
    const pool = [jumeau("fictif-5000", 500, { battery_mah: 5000 }, 50), jumeau("fictif-7000", 500, { battery_mah: 7000 }, 50)];
    const a: Answers = { ...base, priorities: ["autonomie"], usage: "intensif" };
    expect(scoreOf(a, pool, "fictif-7000")).toBe(scoreOf(a, pool, "fictif-5000"));
  });

  it("cocher un usage déjà couvert par les priorités ne change pas l'ordre (cas C : « travail » recompte fluidité et autonomie)", () => {
    const a = CAS.find((c) => c.id === "C-libre")!.answers;
    expect(names(a)).toEqual(names({ ...a, usages: [] }));
  });

  it("un écart négligeable ne vaut pas un point entier (51 h contre 50 h)", () => {
    const pool = [jumeau("fictif-50h", 500, {}, 50), jumeau("fictif-51h", 500, {}, 51)];
    const a: Answers = { ...base, priorities: ["autonomie"] };
    expect(scoreOf(a, pool, "fictif-51h") - scoreOf(a, pool, "fictif-50h")).toBeLessThan(0.1);
  });

  it("l'ordre de deux téléphones ne dépend pas de la présence d'un troisième (normalisation min–max)", () => {
    const A = jumeau("fictif-a", 500, { chip_score: 50 }, 60), B = jumeau("fictif-b", 500, { chip_score: 90 }, 50);
    const C = jumeau("fictif-c", 500, { chip_score: 50 }, 100);
    const a: Answers = { ...base, priorities: ["autonomie", "fluidite"] };
    const order = (pool: typeof A[]) => rank(a, pool.map(entry), FIGE).map((x) => x.e.model.id).filter((id) => id !== "fictif-c");
    expect(order([A, B, C])).toEqual(order([A, B]));
  });

  it("une donnée inconnue est traitée de la même façon partout (priorités, usages, intensité)", () => {
    // Batterie inconnue : même valeur retenue pour l'autonomie, qu'elle vienne d'une priorité, d'un usage ou de l'intensité.
    const sans = fictif({ id: "fictif-batterie-inconnue", price: 500, specs: { chip_score: 60 } });
    const pts = (a: Answers) => { const x = scoreEntries(a, [entry(sans)], FIGE)[0]; return x.contrib.autonomie! / effectiveWeights(a).quality.autonomie!; };
    const v = pts({ ...base, priorities: ["autonomie"] });
    expect(pts({ ...base, priorities: ["photo"], usages: ["appels"] })).toBeCloseTo(v, 6);
    expect(pts({ ...base, priorities: ["photo"], usage: "intensif" })).toBeCloseTo(v, 6);
    expect(v).toBeGreaterThan(0); // ni la pire valeur…
    expect(v).toBeLessThan(0.5);  // …ni la valeur neutre
  });

  it("la vidéo 4K à 30 i/s compte davantage que le 1080p à 30 i/s", () => {
    const k4 = jumeau("fictif-4k30", 500, { video: "4K à 30 i/s" }), hd = jumeau("fictif-1080p", 500, { video: "1080p à 30 i/s" });
    const a: Answers = { ...base, priorities: ["video"] };
    expect(rawMetric("video", entry(k4), a, FIGE)!).toBeGreaterThan(rawMetric("video", entry(hd), a, FIGE)!);
  });

  it("taille : le score de profil et le filtre de format s'accordent aux bornes (6,3″ « standard »)", () => {
    const m = jumeau("fictif-6-3", 500, { screen_in: 6.3 });
    const fit = profileFit(entry(m), { ...base, size: "standard" }, FIGE).parts.taille;
    expect(fit === 1).toBe(formatMatches(m, "standard"));
  });

  it("« Pourquoi il est N°1 » cite une priorité sur laquelle le N°1 devance le N°2 (cas C : S26 contre S26 FE)", () => {
    const a = CAS.find((c) => c.id === "C-compact")!.answers;
    const choices = topChoices(a, catalogueFige(), FIGE);
    const text = explainChoices(choices, a, FIGE).items[0].versus ?? "";
    expect(text).toMatch(/puce|puissan|fluid|autonomie|batterie|tient/);
  });

  it("aucun avantage n'est justifié par la seule gamme (« comme le veut sa gamme »)", () => {
    for (const c of CAS) {
      const ch = topChoices(c.answers, poolOf(c), FIGE);
      if (ch.length < 2) continue;
      for (const it of explainChoices(ch, c.answers, FIGE).items) expect(`${it.lead} ${it.versus} ${it.behind}`, c.id).not.toMatch(/comme le veut sa gamme/);
    }
  });

  it("une caractéristique publiée « non » n'est pas décrite comme « non publiée » (REDMI 15C, stabilisation absente)", () => {
    const a = CAS.find((c) => c.id === "E-200")!.answers;
    const ch = topChoices(a, catalogueFige(), FIGE);
    const i = ch.findIndex((c) => c.model.id === "redmi-15c");
    expect(i).toBeGreaterThan(-1);
    expect(explainChoices(ch, a, FIGE).items[i].lead).not.toMatch(/ne sont pas publiées/);
  });

  it("sans aucun prix connu et priorité « prix », les pistes ne sont pas présentées comme un classement (P10)", () => {
    const c = CAS.find((x) => x.id === "E-50")!;
    const t = trace(c.answers, poolOf(c), FIGE, { counterfactual: false });
    expect(t.leads.every((l) => l.norms.prix == null)).toBe(true);
    // Étape 2 : la page les affiche sans rang (« Piste à vérifier », liste <ul>) ; rendu vérifié dans classement-etape2.test.ts.
    expect(t.podium).toHaveLength(0);
  });

  it("étape 2 · exigence « haut de gamme » : seuls les haut de gamme prouvés, sans l'entrée de gamme à 300 € (B-haut-de-gamme)", () => {
    const c = CAS.find((x) => x.id === "B-haut-de-gamme")!;
    expect(names(c.answers, poolOf(c) as ReturnType<typeof catalogueFige>)).toEqual(["fictif-haut-equilibre-1", "fictif-haut-equilibre-2", "fictif-haut-equilibre-3"]);
  });
});
