// Règles de l'étape 2 du chantier « pertinence du moteur » (catalogue figé au 19-12-2026 et téléphones « fictif-… »).
// Chaque bloc correspond à une partie de la consigne : réponses conservées, calcul traçable, intention de gamme,
// explications fidèles au calcul. Les constats de l'étape 1 restent dans classement-regles.test.ts.
import { describe, expect, it } from "vitest";
import { parseAnswers, setPriorityAt, toggleUsage, toParams } from "../src/lib/answers";
import {
  effectiveWeights, formatMatches, quality, rangeEvidence, rangeMode, rangeSavings, rank, scoreEntries, sizeClass, topChoices,
  type Answers, type Entry,
} from "../src/lib/engine";
import { decisiveFactors, explainChoices } from "../src/lib/explain";
import { RANK_TEXT, rankLabel } from "../src/lib/podium-label";
import { PREMIUM_AUTO_FROM, UNKNOWN_VALUE } from "../src/lib/weights";
import { trace } from "../scripts/diagnostic/trace";
import { ANCIEN_HAUT_SOLDE, CAS, COUTEUX_FAIBLE, FIGE, POOL_A, POOL_G_SANS_PREMIUM, catalogueFige, fictif, poolOf } from "./fixtures/classement/profils";

const entry = (m: ReturnType<typeof fictif>): Entry => ({ model: m, config: m.configs[0], offer: m.configs[0].offers[0], total: m.configs[0].offers[0].price });
const ids = (a: Answers, pool: ReturnType<typeof fictif>[] | ReturnType<typeof catalogueFige>) => topChoices(a, pool, FIGE).map((c) => c.model.id);
const A = CAS.find((c) => c.id === "A-fictif")!.answers;
const jumeau = (id: string, price: number, extra: Record<string, unknown> = {}, autonomy_h = 50) =>
  fictif({ id, price, autonomy_h, specs: { chip_score: 60, chip_tier: 3, refresh_hz: 120, ram_gb: 8, battery_mah: 5000, screen_in: 6.5, optical_zoom: 1, ois: true, cameras: "50 Mpx principal", video: "4K à 30 i/s", ...extra } });
const base: Answers = { budget: 800, conditions: ["neuf"], priorities: ["photo"], os: "android" };

describe("1 · Réponses conservées et affirmations exactes", () => {
  it("changer la 2e priorité garde la 3e ; un doublon échange les rangs ; retirer un choix ne décale que les suivants", () => {
    expect(setPriorityAt(["photo", "autonomie", "fluidite"], 1, "ecran")).toEqual(["photo", "ecran", "fluidite"]);
    expect(setPriorityAt(["photo", "autonomie", "fluidite"], 1, "fluidite")).toEqual(["photo", "fluidite", "autonomie"]);
    expect(setPriorityAt(["photo", "autonomie", "fluidite"], 0, "fluidite")).toEqual(["fluidite", "autonomie", "photo"]);
    expect(setPriorityAt(["photo", "autonomie", "fluidite"], 1, null)).toEqual(["photo", "fluidite"]);
    expect(setPriorityAt(["photo", "autonomie"], 2, "ecran")).toEqual(["photo", "autonomie", "ecran"]);
    expect(setPriorityAt(["photo"], 0, null)).toEqual(["photo"]); // la priorité principale ne se retire pas
    expect(toggleUsage(["photo", "jeux"], "travail")).toEqual(["photo", "jeux", "travail"]);
    expect(toggleUsage(["photo", "jeux"], "photo")).toEqual(["jeux"]);
  });

  it("toutes les réponses font l'aller-retour par l'URL (partage, retouche, retour du comparateur), gamme comprise", () => {
    const a: Answers = { ...A, usages: ["travail", "photo"], keepYears: 5, forWho: "senior", size: "compact", sizeStrict: true, needWater: true, range: "eco" };
    const back = parseAnswers(Object.fromEntries(toParams(a)))!;
    expect(back).toMatchObject({ priorities: a.priorities, usages: a.usages, keepYears: 5, forWho: "senior", size: "compact", sizeStrict: true, range: "eco" });
    expect(ids(back, POOL_A)).toEqual(ids(a, POOL_A));
    // Lien modifié à la main avec des doublons : la première occurrence garde son rang.
    expect(parseAnswers({ budget: "500", prio: "photo,photo,autonomie", usages: "jeux,jeux" })).toMatchObject({ priorities: ["photo", "autonomie"], usages: ["jeux"] });
    // Ancien lien sans « gamme » : réglage automatique.
    expect(parseAnswers({ budget: "1200", prio: "photo" })!.range).toBeUndefined();
  });

  it("une seule classification du format, mêmes bornes pour l'interface, le filtre et le score", () => {
    const at = (inch: number) => sizeClass({ form_factor: "classique", specs: { screen_in: inch } });
    expect([6.29, 6.3, 6.30000001, 6.31, 6.69, 6.7, 6.71].map(at)).toEqual(["compact", "compact", "compact", "standard", "standard", "grand", "grand"]);
    expect(sizeClass({ form_factor: "pliable", specs: { screen_in: 6.3 } })).toBe("pliable");
    expect(sizeClass({ form_factor: "classique", specs: {} })).toBeNull();
    for (const inch of [6.29, 6.3, 6.31, 6.69, 6.7, 6.71]) {
      const m = jumeau(`fictif-${inch}`, 500, { screen_in: inch });
      for (const size of ["compact", "standard", "grand"] as const) {
        const fit = scoreEntries({ ...base, size }, [entry(m)], FIGE)[0].contrib.taille!;
        expect(fit === effectiveWeights({ ...base, size }).profile.taille, `${inch}″ ${size}`).toBe(formatMatches(m, size));
      }
    }
  });

  it("préférence de format non respectée : la page le dit ; exigence stricte : filtre conservé", () => {
    const c = CAS.find((x) => x.id === "E-compact-exige")!;
    for (const ch of topChoices(c.answers, poolOf(c), FIGE)) expect(formatMatches(ch.model, "compact")).toBe(true);
  });

  it("sans offre admissible, les pistes sont rendues sans rang ni superlatif (P10)", () => {
    const c = CAS.find((x) => x.id === "E-50")!;
    const t = trace(c.answers, poolOf(c), FIGE, { counterfactual: false });
    expect(t.podium).toHaveLength(0);
    // La page passe « unranked » à Podium et PodiumCard pour les pistes (resultats/page.tsx › CatalogPicks).
    expect([0, 1, 2].map((i) => rankLabel(i, true))).toEqual([{ kind: "piste" }, { kind: "piste" }, { kind: "piste" }]);
    expect(RANK_TEXT.piste).toBe("Piste à vérifier");
    expect([0, 1].map((i) => rankLabel(i, false))).toEqual([{ kind: "meilleur" }, { kind: "top", n: 2 }]);
  });

  it("une offre expirée ne gagne pas le podium", () => {
    const vieux = jumeau("fictif-offre-vieille", 400, { optical_zoom: 5 });
    vieux.configs[0].offers[0].checked_at = "2026-12-10T06:00:00Z";
    expect(ids(base, [vieux, jumeau("fictif-offre-fraiche", 500)])).toEqual(["fictif-offre-fraiche"]);
  });
});

describe("2 · Calcul sur échelles fixes, poids effectifs, inconnues", () => {
  it("à protocole identique, 1 h vaut peu et 20 h valent nettement plus (sensibilité linéaire)", () => {
    const a: Answers = { ...base, priorities: ["autonomie"] };
    const s = (h: number) => scoreEntries(a, [entry(jumeau(`fictif-${h}h`, 500, {}, h))], FIGE)[0].score;
    expect(s(51) - s(50)).toBeCloseTo(0.02, 3);
    expect(s(70) - s(50)).toBeCloseTo(0.4, 3);
    expect(s(70) - s(50)).toBeCloseTo(20 * (s(51) - s(50)), 3);
  });

  it("le score d'un téléphone ne dépend pas des autres candidats", () => {
    const x = jumeau("fictif-x", 500, {}, 55);
    const alone = scoreEntries(A, [entry(x)], FIGE)[0].score;
    const among = scoreEntries(A, [entry(x), ...POOL_A.map(entry)], FIGE)[0].score;
    expect(among).toBe(alone);
  });

  it("« travail » ne recompte pas fluidité et autonomie déjà demandées ; « vidéos et réseaux » garde l'écran, nouveau", () => {
    const w = effectiveWeights({ ...base, priorities: ["fluidite", "autonomie"], usages: ["travail", "media"] });
    expect(w.covered).toEqual(expect.arrayContaining([{ from: "usage", quality: "fluidite" }, { from: "usage", quality: "autonomie" }]));
    expect(w.quality.ecran).toBeGreaterThan(0);
    expect(w.quality.fluidite).toBe(0.65);
    expect(w.quality.autonomie).toBe(0.35);
  });

  it("aucun bonus de prix implicite : « léger », « appels » et « pour un enfant » ne pèsent pas le prix", () => {
    for (const patch of [{ usage: "leger" as const }, { usages: ["appels" as const] }, { forWho: "enfant" as const }]) expect(effectiveWeights({ ...base, ...patch }).quality.prix).toBeUndefined();
  });

  it("un sous-critère connu chez A et B compte même si C ne le publie pas", () => {
    const avec = jumeau("fictif-ois-oui", 500, { ois: true }), sans = jumeau("fictif-ois-non", 500, { ois: false });
    const inconnu = jumeau("fictif-ois-inconnu", 500, { ois: undefined });
    const order = rank(base, [avec, sans, inconnu].map(entry), FIGE).map((x) => x.e.model.id);
    expect(order.indexOf("fictif-ois-oui")).toBeLessThan(order.indexOf("fictif-ois-non"));
  });

  it("un modèle peu documenté ne gagne pas parce que ses lacunes sont ignorées", () => {
    const documente = jumeau("fictif-documente", 500, {}, 52);
    const lacunaire = fictif({ id: "fictif-lacunaire", price: 500, specs: { screen_in: 6.5 } });
    for (const p of ["autonomie", "fluidite", "photo", "video"] as const) {
      const a: Answers = { ...base, priorities: [p] };
      expect(ids(a, [documente, lacunaire])[0], p).toBe("fictif-documente");
      expect(quality(p, entry(lacunaire), a, FIGE).value, p).toBeNull();
      expect(scoreEntries(a, [entry(lacunaire)], FIGE)[0].contrib[p]).toBeCloseTo(UNKNOWN_VALUE[p], 6);
    }
  });

  it("avis partagés et absence d'avis : aucun point, mais la provenance les distingue", () => {
    const c = CAS.find((x) => x.id === "F-contradictoire")!;
    const t = trace(c.answers, poolOf(c), FIGE, { counterfactual: false });
    expect(t.contributions[0].score).toBe(t.contributions[1].score);
    const details = t.contributions.map((r) => r.qualities[0].detail).join(" | ");
    expect(details).toMatch(/partag/);
    expect(details).toMatch(/aucun test/);
  });

  it("vidéo : 4K à 60 > 4K à 30 > 1080p à équipement égal, sans que la définition seule l'emporte sur des tests faibles", () => {
    const a: Answers = { ...base, priorities: ["video"] };
    const v = (video: string, reviews = {}) => quality("video", entry(fictif({ id: "fictif-v", price: 500, specs: { video, ois: true, chip_tier: 3 }, reviews })), a, FIGE).value!;
    expect(v("4K à 60 i/s")).toBeGreaterThan(v("4K à 30 i/s"));
    expect(v("4K à 30 i/s")).toBeGreaterThan(v("1080p à 30 i/s"));
    const tests = (level: "tres_bon" | "faible") => ({ video: { verdict: level, count: 2, sources: [] } });
    expect(v("4K à 30 i/s", tests("tres_bon"))).toBeGreaterThan(v("4K à 60 i/s", tests("faible")));
  });

  it("P28 (cas C) : la trace donne les contributions du S26 et du S26 FE ; le format compact ne pèse que s'il est demandé", () => {
    const c = CAS.find((x) => x.id === "C-compact")!;
    const rows = trace(c.answers, poolOf(c), FIGE, { counterfactual: false }).contributions;
    const s26 = rows.find((r) => r.modelId === "samsung-galaxy-s26")!, fe = rows.find((r) => r.modelId === "samsung-galaxy-s26-fe")!;
    expect(s26 && fe).toBeTruthy();
    for (const r of [s26, fe]) expect(Math.abs(r.ecartScore)).toBeLessThan(0.002);
    expect(s26.profile.find((p) => p.k === "taille")).toBeTruthy();
    const libre = trace({ ...c.answers, size: null }, poolOf(c), FIGE, { counterfactual: false }).contributions;
    expect(libre[0].profile.find((p) => p.k === "taille")).toBeUndefined();
  });
});

describe("3 · Intention de gamme", () => {
  it("seuil automatique à 1 000 € inclus, neutralisé par une priorité prix ou un choix explicite", () => {
    expect(PREMIUM_AUTO_FROM).toBe(1000);
    expect(rangeMode({ ...A, budget: 999 })).toBe("meilleur");
    expect(rangeMode({ ...A, budget: 1000 })).toBe("haut-auto");
    expect(rangeMode({ ...A, budget: 1001 })).toBe("haut-auto");
    expect(rangeMode({ ...A, priorities: ["autonomie", "prix"] })).toBe("meilleur");
    expect(rangeMode({ ...A, range: "meilleur" })).toBe("meilleur");
    expect(rangeMode({ ...A, budget: 300, range: "haut" })).toBe("haut-exige");
  });

  it("profil A à 1 000 € : trois haut de gamme prouvés, l'entrée de gamme à 300 € présentée à part comme économie", () => {
    expect(ids(A, POOL_A)).not.toContain("fictif-entree-batterie");
    expect(ids(A, POOL_A)).toHaveLength(3);
    const savings = rangeSavings(A, POOL_A, FIGE, topChoices(A, POOL_A, FIGE));
    expect(savings.map((c) => c.model.id)).toEqual(["fictif-entree-batterie"]);
    // Préférence désactivée (« Le meilleur dans mon budget ») : classement général de tous les modèles. Sur échelles fixes,
    // ses mAh ne suffisent plus : 60 h contre 50–54 h ne compensent pas une puce de 38 contre 85–96 (il est 4e).
    const all = rank({ ...A, range: "meilleur" }, POOL_A.map(entry), FIGE).map((x) => x.e.model.id);
    expect(ids({ ...A, range: "meilleur" }, POOL_A)).toEqual(all.slice(0, 3));
    expect(all[3]).toBe("fictif-entree-batterie");
  });

  it("en mode économie, le modèle à 300 € gagne s'il satisfait la priorité principale", () => {
    expect(ids({ ...A, range: "eco" }, POOL_A)[0]).toBe("fictif-entree-batterie");
  });

  it("haut de gamme exigé + priorité prix : le moins cher des haut de gamme prouvés", () => {
    const c = CAS.find((x) => x.id === "B-haut-prix")!;
    expect(ids(c.answers, POOL_A)).toEqual(["fictif-haut-equilibre-3", "fictif-haut-equilibre-2", "fictif-haut-equilibre-1"]);
  });

  it("zéro, un ou trois haut de gamme : classement normal signalé, podium réduit, podium complet ; exigé sans aucun : vide", () => {
    expect(ids(A, POOL_G_SANS_PREMIUM)).toHaveLength(3); // auto, aucun premium : classement normal (la page le signale)
    expect(ids({ ...A, range: "haut" }, POOL_G_SANS_PREMIUM)).toEqual([]);
    expect(ids(A, [...POOL_G_SANS_PREMIUM, ANCIEN_HAUT_SOLDE])).toEqual(["fictif-ancien-haut-solde"]);
    expect(rangeEvidence(ANCIEN_HAUT_SOLDE, FIGE).level).toBe("haut"); // un ancien premium soldé à 500 € reste éligible
    expect(rangeEvidence(COUTEUX_FAIBLE, FIGE).level).toBe("non"); // le prix ne fait pas la gamme
    expect(ids({ ...A, range: "haut" }, [...POOL_G_SANS_PREMIUM, ANCIEN_HAUT_SOLDE, COUTEUX_FAIBLE])).toEqual(["fictif-ancien-haut-solde"]);
  });

  it("la gamme ne se déduit ni de la seule puce, ni du prix, ni de la marque", () => {
    const pucePuissante = fictif({ id: "fictif-puce-seule", price: 1500, specs: { chip_score: 99, chip_tier: 5, refresh_hz: 60, screen_tech: "LCD", optical_zoom: 1, ois: false, video: "1080p à 30 i/s" }, autonomy_h: 40, securityEnd: "2027-06-01" });
    expect(rangeEvidence(pucePuissante, FIGE).level).toBe("non");
    const inconnu = fictif({ id: "fictif-gamme-inconnue", price: 900, specs: { chip_score: 90, refresh_hz: 120, screen_tech: "OLED" } });
    expect(rangeEvidence(inconnu, FIGE).level).toBe("incertain");
  });

  it("dominance : un modèle moins bon partout et plus cher ne passe jamais devant, quel que soit le mode", () => {
    const bon = jumeau("fictif-domine-pas", 600, { chip_score: 80, optical_zoom: 3 }, 60);
    const domine = jumeau("fictif-domine", 700, { chip_score: 50, optical_zoom: 1 }, 45);
    for (const range of [undefined, "meilleur", "eco"] as const) {
      const order = ids({ ...A, range, budget: 800 }, [domine, bon]);
      expect(order.indexOf("fictif-domine-pas"), String(range)).toBeLessThan(order.indexOf("fictif-domine"));
    }
  });
});

describe("4 · Explications fidèles au calcul", () => {
  it("le N°1 ne cite jamais un critère dont la contribution est nulle ou défavorable face au N°2", () => {
    const words: Record<string, RegExp> = { autonomie: /autonomie|batterie/, fluidite: /puce|fluide|mémoire/, jeux: /puce|graphisme|fluide|mémoire/, longevite: /correctifs|suivi/, photo: /photo|téléobjectif|zoom|grand-angle|stabilisation/, video: /vidéo|stabilisation/ };
    for (const c of CAS) {
      const ch = topChoices(c.answers, poolOf(c), FIGE);
      if (ch.length < 2) continue;
      const f = decisiveFactors(ch[0], ch[1]);
      const head = (explainChoices(ch, c.answers, FIGE).items[0].lead + " " + (explainChoices(ch, c.answers, FIGE).items[0].versus ?? "")).split(/En retrait|Hors de tes critères|Moins bon que/)[0].replace(/\(.*?\)/g, "");
      for (const [k, re] of Object.entries(words)) {
        const counted = f.wins.some((w) => w.k === k);
        if (!counted && !f.wins.some((w) => re.test(String(w.k))) && re.test(head) && !f.tie) {
          // Une mention n'est admise que si le facteur gagne réellement des points (ou si un autre facteur gagnant la partage).
          const sharing = f.wins.some((w) => (words[w.k] ?? /$^/).test(head.match(re)?.[0] ?? ""));
          expect(sharing, `${c.id} cite ${k} sans contribution : « ${head} »`).toBe(true);
        }
      }
    }
  });

  it("si le N°1 perd sur la priorité principale, le texte dit ce qui compense réellement", () => {
    const a: Answers = { ...base, priorities: ["autonomie", "fluidite"] };
    const x = jumeau("fictif-endurant", 500, { chip_score: 30 }, 52), y = jumeau("fictif-rapide", 500, { chip_score: 95 }, 50);
    const ch = topChoices(a, [x, y], FIGE);
    expect(ch[0].model.id).toBe("fictif-rapide");
    const t = `${explainChoices(ch, a, FIGE).items[0].lead} ${explainChoices(ch, a, FIGE).items[0].versus ?? ""}`;
    expect(t).toMatch(/Moins bon que le Fictif endurant sur l'autonomie/);
    expect(t).toMatch(/puce environ \d+ % plus puissante/);
  });

  it("égalité de données : le texte le dit, même quand le prix départage", () => {
    const ch = topChoices(base, [jumeau("fictif-jumeau-cher", 600), jumeau("fictif-jumeau-moins-cher", 550)], FIGE);
    expect(ch[0].model.id).toBe("fictif-jumeau-moins-cher");
    const t = `${explainChoices(ch, base, FIGE).items[0].lead} ${explainChoices(ch, base, FIGE).items[0].versus ?? ""}`;
    expect(t).toMatch(/À égalité avec le Fictif jumeau cher sur tes critères, d'après les données disponibles : il passe devant parce qu'il coûte 50 € de moins/);
  });

  it("aucune explication ne s'appuie sur la gamme (cartes et comparateur)", () => {
    for (const c of CAS) {
      const ch = topChoices(c.answers, poolOf(c), FIGE);
      if (!ch.length) continue;
      for (const it of explainChoices(ch, c.answers, FIGE).items) expect(JSON.stringify(it), c.id).not.toMatch(/gamme/);
    }
  });
});
