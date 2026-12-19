// Étape 3 — prix datés (à confirmer) dans le podium unique « Nos choix pour ton profil ».
// Données FICTIVES uniquement (téléphones « fictif-… », vendeurs et URL example.test) : rien n'est écrit en base.
// Date figée : 19-12-2026 12:00 UTC. Budget de référence : 500 €.
import { describe, expect, it } from "vitest";
import { datedEntries, isFresh, rangeMode, rank, topChoices, type Answers, type CandidateModel, type OfferLite } from "../src/lib/engine";
import { DATED_FORBIDDEN, DATED_LABELS, DATED_RULES, freshness, latestDated, observedTotal, rejectReason, renewLevel, type PriceObservation } from "../src/lib/dated-prices";
import { explainChoices } from "../src/lib/explain";
import { freshOfferOk } from "../scripts/prix/charger";
import { fictif } from "./fixtures/classement/profils";

const T = new Date("2026-12-19T12:00:00Z");
const ALL = new Set(["src-a", "src-b"]);
const ago = (days: number, minutes = 0) => new Date(T.getTime() - days * 864e5 - minutes * 6e4).toISOString();

function obs(p: Partial<PriceObservation> & { modelId: string; storageGb: number; price: number; days: number }): PriceObservation {
  const { days, ...rest } = p;
  const observedAt = ago(days);
  return {
    id: `t:${p.modelId}-${p.storageGb}:${p.seller ?? "a"}@${observedAt}`, condition: "neuf", seller: "Vendeur A", platform: null,
    url: "https://example.test/fiche", country: "FR", currency: "EUR", shipping: 0, mandatoryFees: 0, stock: "en_stock", offerType: "comptant",
    conditions: null, validUntil: null, observedAt, importedAt: T.toISOString(), method: "manuel", sourceId: "src-a", proof: "test", variantCheck: "ok",
    ...rest,
  };
}

const HAUT = { chip_score: 92, chip_tier: 5, chip_gaming: 90, refresh_hz: 120, ram_gb: 12, battery_mah: 5000, screen_in: 6.6, optical_zoom: 3, ois: true, cameras: "50 Mpx principal, 12 Mpx ultra grand-angle, 10 Mpx téléobjectif", video: "4K à 60 i/s", screen_tech: "LTPO AMOLED" };
const MOYEN = { chip_score: 55, chip_tier: 3, chip_gaming: 50, refresh_hz: 120, ram_gb: 8, battery_mah: 5000, screen_in: 6.6, optical_zoom: 1, ois: true, cameras: "50 Mpx principal", video: "4K à 30 i/s" };

/** Le meilleur téléphone du test n'a QUE des relevés (aucune offre du jour). */
function meilleur(observations: PriceObservation[], offers: OfferLite[] = []): CandidateModel {
  const m = fictif({ id: "fictif-meilleur", price: 400, specs: HAUT, autonomy_h: 56 });
  m.configs[0] = { ...m.configs[0], id: "fictif-meilleur-256", offers, observations };
  return m;
}
const rival = (id: string, price: number) => fictif({ id, price, specs: MOYEN, autonomy_h: 45 });
const offerFor = (m: CandidateModel, price: number, extra: Partial<OfferLite> = {}): OfferLite => ({ ...m.configs[0].offers[0], ...rival("x", 1).configs[0].offers[0], id: `o-${price}`, price, checked_at: ago(0, 60), ...extra });
const base: Answers = { budget: 500, conditions: ["neuf"], priorities: ["photo"], os: "android" };
const ids = (a: Answers, pool: CandidateModel[]) => topChoices(a, pool, T).map((c) => c.model.id);

describe("§3.6 cas de référence (budget 500 €)", () => {
  const releve400 = obs({ modelId: "fictif-meilleur", storageGb: 256, price: 400, days: 15 });
  const pool = (m: CandidateModel) => [m, rival("fictif-rival-1", 350), rival("fictif-rival-2", 300), rival("fictif-rival-3", 450)];

  it("relevé à 400 € il y a 15 jours : reste N°1, avec l'avertissement", () => {
    const c = topChoices(base, pool(meilleur([releve400])), T);
    expect(c[0].model.id).toBe("fictif-meilleur");
    expect(c[0].kind).toBe("date");
    expect(c[0].dated?.amount).toBe(400);
    expect(c[0].offer.available).toBe(false); // jamais une offre actuelle
    expect(c.slice(1).every((x) => x.kind === "verifie")).toBe(true); // 3 concurrents à prix récents
  });

  it("nouveau prix du jour à 280 € : c'est lui qui s'affiche (offre vérifiée)", () => {
    const m = meilleur([releve400]);
    m.configs[0].offers = [offerFor(m, 280)];
    const c = topChoices(base, pool(m), T);
    expect(c[0].model.id).toBe("fictif-meilleur");
    expect(c[0].kind).toBe("verifie");
    expect(c[0].total).toBe(280);
  });

  it("nouveau prix du jour à 549 € : sorti, jamais repêché par l'ancien prix", () => {
    const m = meilleur([releve400]);
    m.configs[0].offers = [offerFor(m, 549)];
    expect(ids(base, pool(m))).not.toContain("fictif-meilleur");
  });

  it("promotion à 400 € terminée : exclue", () => {
    const promo = obs({ modelId: "fictif-meilleur", storageGb: 256, price: 400, days: 15, validUntil: "2026-12-10" });
    expect(ids(base, pool(meilleur([promo])))).not.toContain("fictif-meilleur");
  });

  it("filtre strict : un prix daté respecte les mêmes exigences (étanchéité)", () => {
    const m = meilleur([releve400]);
    m.specs = { ...m.specs, ip: null };
    expect(ids({ ...base, needWater: true }, pool(m))).not.toContain("fictif-meilleur");
  });

  it("priorité prix : les offres vérifiées passent devant ; un prix daté n'est jamais « le moins cher »", () => {
    const m = meilleur([obs({ modelId: "fictif-meilleur", storageGb: 256, price: 199, days: 10 })]);
    const c = topChoices({ ...base, priorities: ["prix"] }, pool(m), T);
    expect(c[0].kind).toBe("verifie");
    expect(c.every((x) => !x.datedLead)).toBe(true);
  });

  it("priorité économie avec SEULEMENT des prix datés : pistes à vérifier, aucun gagnant économique", () => {
    const m = meilleur([obs({ modelId: "fictif-meilleur", storageGb: 256, price: 199, days: 10 })]);
    const c = topChoices({ ...base, priorities: ["prix"] }, [m], T);
    expect(c).toHaveLength(1);
    expect(c[0].datedLead).toBe(true);
    const ex = explainChoices(c, { ...base, priorities: ["prix"] }, T);
    expect(ex.items[0].lead).not.toMatch(/le plus bas parmi/);
    expect(c[0].why).not.toMatch(/le plus bas/);
  });

  it("autre capacité : une offre du jour sur 512 Go ne vaut pas pour 256 Go, et inversement (aucune extrapolation)", () => {
    const m = meilleur([releve400]);
    m.configs.push({ id: "fictif-meilleur-512", storage_gb: 512, ram_gb: 12, offers: [offerFor(m, 699)] });
    const d = datedEntries(base, [m], T);
    expect(d.map((e) => e.config.id)).toEqual(["fictif-meilleur-256"]);
    const c = topChoices(base, pool(m), T);
    expect(c[0].config.id).toBe("fictif-meilleur-256");
    expect(c[0].kind).toBe("date");
  });

  it("« Prix vérifiés uniquement » retire les prix datés", () => {
    expect(ids({ ...base, verifiedOnly: true }, pool(meilleur([releve400])))).not.toContain("fictif-meilleur");
  });

  it("à pertinence égale, l'offre vérifiée passe devant le prix daté", () => {
    const twin = fictif({ id: "fictif-jumeau", price: 400, specs: HAUT, autonomy_h: 56 });
    const r = rank(base, [...datedEntries(base, [meilleur([releve400])], T), { model: twin, config: twin.configs[0], offer: twin.configs[0].offers[0], total: 400 }], T);
    expect(r[0].e.model.id).toBe("fictif-jumeau");
  });

  it("les explications ne comparent jamais un prix daté au présent", () => {
    const c = topChoices(base, pool(meilleur([releve400])), T);
    const ex = explainChoices(c, base, T);
    const all = ex.items.flatMap((i) => [i.lead, i.versus, i.behind]).filter(Boolean).join(" ");
    expect(all).not.toMatch(/de moins que|coûte .* de (moins|plus)|moins cher|même prix/);
  });
});

describe("Mentions d'une carte à prix daté", () => {
  it("libellés obligatoires, sans mention interdite", () => {
    const lines = [DATED_LABELS.lastSeen("4 décembre 2026", "400 €"), DATED_LABELS.verify, DATED_LABELS.button];
    expect(lines[0]).toBe("Dernier prix relevé le 4 décembre 2026 : 400 €");
    expect(lines[1]).toBe("Prix et disponibilité à vérifier");
    expect(lines[2]).toBe("Vérifier le prix");
    for (const l of lines) for (const re of DATED_FORBIDDEN) expect(l).not.toMatch(re);
    expect(DATED_LABELS.noneToday).toBe("Aucune offre vérifiée aujourd'hui");
  });
});

describe("Fraîcheur : bornes exactes", () => {
  it("3 jours pile = actuel ; une minute de plus = daté (politique des 3 jours)", () => {
    expect(freshness(ago(3), T)).toBe("actuel");
    expect(freshness(ago(3, 1), T)).toBe("date");
    expect(DATED_RULES.verifiedMaxDays).toBe(3);
    const o = rival("x", 100).configs[0].offers[0];
    expect(isFresh({ ...o, checked_at: ago(3) }, T)).toBe(true);
    expect(isFresh({ ...o, checked_at: ago(3, 1) }, T)).toBe(false);
  });
  it("30 jours inclus = daté (indicatif) ; au-delà = historique seul", () => {
    expect(freshness(ago(30), T)).toBe("date");
    expect(freshness(ago(30, 1), T)).toBe("historique");
  });
  it("file de renouvellement : < 15 j rien ; 15 à < 20 j à renouveler ; ≥ 20 j prioritaire ; > 30 j hors délai", () => {
    expect(renewLevel(ago(14, 1439), T)).toBe("aucun");
    expect(renewLevel(ago(15), T)).toBe("a_renouveler");
    expect(renewLevel(ago(19, 1439), T)).toBe("a_renouveler");
    expect(renewLevel(ago(20), T)).toBe("prioritaire");
    expect(renewLevel(ago(30, 1), T)).toBe("hors_delai");
  });
});

describe("Choix du dernier relevé fiable", () => {
  const k = { modelId: "m", storageGb: 128 };
  it("un relevé plus récent du même vendeur contredit l'ancien, même plus bas (jamais le minimum historique)", () => {
    const d = latestDated([obs({ ...k, price: 300, days: 12 }), obs({ ...k, price: 380, days: 6 })], T, ALL);
    expect(d?.amount).toBe(380);
  });
  it("rupture constatée plus récemment : plus aucun prix daté pour ce vendeur", () => {
    expect(latestDated([obs({ ...k, price: 300, days: 12 }), obs({ ...k, price: 300, days: 5, stock: "rupture" })], T, ALL)).toBeNull();
  });
  it("sources combinées : le plus bas des derniers relevés de chaque vendeur", () => {
    const d = latestDated([obs({ ...k, price: 320, days: 8 }), obs({ ...k, price: 310, days: 9, seller: "Vendeur B", sourceId: "src-b" })], T, ALL);
    expect(d?.amount).toBe(310);
    expect(d?.seller).toBe("Vendeur B");
  });
  it("ancien puis récent : un relevé du jour n'est pas un prix daté (traité comme offre actuelle)", () => {
    expect(latestDated([obs({ ...k, price: 320, days: 1 })], T, ALL)).toBeNull();
  });
  it("frais inconnus ≠ 0 : total incomplet refusé pour un prix daté ; accepté seulement pour une offre du jour « frais à vérifier »", () => {
    const o = obs({ ...k, price: 300, days: 8, shipping: null });
    expect(observedTotal(o)).toBeNull();
    expect(rejectReason(o, T, ALL)).toMatch(/total incomplet/);
    expect(freshOfferOk(rejectReason(o, T, ALL))).toBe(true);
    expect(freshOfferOk(rejectReason({ ...o, stock: "rupture" }, T, ALL))).toBe(false);
  });
  it("prix conditionnel, reprise, source non approuvée, variante incertaine : refusés", () => {
    expect(rejectReason(obs({ ...k, price: 250, days: 8, offerType: "reprise" }), T, ALL)).toMatch(/reprise/);
    expect(rejectReason(obs({ ...k, price: 250, days: 8, conditions: "avec forfait 24 mois" }), T, ALL)).toMatch(/conditions/);
    expect(rejectReason(obs({ ...k, price: 250, days: 8, sourceId: "inconnue" }), T, ALL)).toMatch(/non approuvée/);
    expect(rejectReason(obs({ ...k, price: 250, days: 8, variantCheck: "incertaine" }), T, ALL)).toMatch(/variante/);
  });
});

describe("§0.3 haut de gamme sans modèle confirmé", () => {
  const premium = (id: string, price: number) => fictif({ id, price, specs: HAUT, autonomy_h: 56 });
  it("préférence automatique à partir de 1 000 € exactement, neutralisée par une priorité prix", () => {
    expect(rangeMode({ ...base, budget: 999 })).toBe("meilleur");
    expect(rangeMode({ ...base, budget: 1000 })).toBe("haut-auto");
    expect(rangeMode({ ...base, budget: 1001 })).toBe("haut-auto");
    expect(rangeMode({ ...base, budget: 1000, priorities: ["prix", "photo"] })).toBe("meilleur");
  });
  it("« Haut de gamme uniquement » : aucun modèle non confirmé, même avec un prix daté ; liste vide plutôt qu'un classement général", () => {
    const moyenDate = rival("fictif-moyen-date", 300);
    moyenDate.configs[0] = { ...moyenDate.configs[0], offers: [], observations: [obs({ modelId: moyenDate.id, storageGb: 256, price: 300, days: 10 })] };
    const a: Answers = { ...base, budget: 1000, range: "haut" };
    expect(topChoices(a, [moyenDate, rival("fictif-moyen", 400)], T)).toEqual([]);
  });
  it("un ancien haut de gamme soldé en prix daté reste admis en mode strict s'il est prouvé haut de gamme", () => {
    const p = premium("fictif-premium-solde", 999);
    p.configs[0] = { ...p.configs[0], offers: [], observations: [obs({ modelId: p.id, storageGb: 256, price: 699, days: 12 })] };
    for (const budget of [999, 1000, 1001]) {
      const c = topChoices({ ...base, budget, range: "haut" }, [p, rival("fictif-moyen", 400)], T);
      expect(c.map((x) => x.model.id), String(budget)).toEqual(["fictif-premium-solde"]);
      expect(c[0].kind).toBe("date");
    }
  });
  it("un prix daté n'assouplit pas la contrainte de gamme en mode automatique (≥ 1 000 €)", () => {
    const p = premium("fictif-premium", 950);
    const moyenDate = rival("fictif-moyen-date", 300);
    moyenDate.configs[0] = { ...moyenDate.configs[0], offers: [], observations: [obs({ modelId: moyenDate.id, storageGb: 256, price: 300, days: 10 })] };
    const c = topChoices({ ...base, budget: 1000 }, [p, moyenDate], T);
    expect(c.map((x) => x.model.id)).toEqual(["fictif-premium"]);
  });
});
