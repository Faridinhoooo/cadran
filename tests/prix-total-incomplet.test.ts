// Étape 3 bis — total incomplet (livraison inconnue) distinct des prix datés, bornes P11 / P14 / P19.
// Données FICTIVES uniquement (téléphones « fictif-… », vendeurs et URL example.test). Date figée : 19-12-2026 12:00 UTC.
import { describe, expect, it } from "vitest";
import { admissibleEntries, topChoices, verifyEntries, type Answers, type CandidateModel, type OfferLite } from "../src/lib/engine";
import { priceStatus } from "../src/lib/price";
import { applyShippingPolicy, type ShippingPolicy } from "../scripts/shipping";
import { fictif } from "./fixtures/classement/profils";

const T = new Date("2026-12-19T12:00:00Z");
const recent = new Date(T.getTime() - 3600e3).toISOString();
const SPECS = { chip_score: 70, chip_tier: 4, chip_gaming: 60, refresh_hz: 120, ram_gb: 8, battery_mah: 5000, screen_in: 6.6, optical_zoom: 1, ois: true, cameras: "50 Mpx principal", video: "4K à 30 i/s" };

function phone(id: string, price: number, extra: Partial<OfferLite> = {}, specs = SPECS): CandidateModel {
  const m = fictif({ id, price, specs, autonomy_h: 50 });
  m.configs[0].offers = [{ ...m.configs[0].offers[0], id: `o-${id}`, price, checked_at: recent, ...extra }];
  return m;
}
/** Politique fictive au format du projet (data/sources/shipping-policies.json), seuil « supérieur à 29 € ». */
const POLICY: ShippingPolicy = { seller: "Boutique test", freeFrom: 29, strictlyAbove: true, quote: "offerte au-dessus de 29 €", url: "https://example.test/faq", checked_at: "2026-12-19" };
const asOffer = (price: number, seller = "Boutique test") => ({ seller, price, shipping: null as number | null, shippingStatus: "inconnue", shippingNote: null as string | null });

describe.each([
  ["P11", 150, 149.99],
  ["P14", 500, 499.99],
  ["P19", 1600, 1599.99],
])("%s : budget %d €, offre à %d €", (_p, budget, price) => {
  const a: Answers = { budget, conditions: ["neuf"], priorities: ["photo"], os: "android" };

  it("livraison inconnue : total non confirmé, jamais garanti dans le budget, exclu des prix vérifiés uniquement", () => {
    const m = phone("fictif-frais", price, { shipping: null, seller: "Boutique test" });
    const st = priceStatus(m.configs[0].offers[0], budget);
    expect(st.kind).toBe("hors_frais");
    expect(st.label).toBe("Livraison à vérifier · total non confirmé");
    expect(st.withinBudget).toBeNull();
    expect(st.budgetNote).toMatch(/^Total non confirmé/);
    expect(admissibleEntries(a, [m], T)).toHaveLength(0);
    expect(verifyEntries(a, [m], T)[0].kind).toBe("frais");
    const normal = topChoices(a, [m], T);
    expect(normal[0].kind).toBe("frais"); // nature distincte : ni « verifie », ni « date »
    expect(normal[0].total).toBeNull();
    expect(topChoices({ ...a, verifiedOnly: true }, [m], T)).toHaveLength(0);
  });

  it("livraison standard gratuite prouvée (vendeur concerné) : total connu, dans le budget", () => {
    const o = applyShippingPolicy(asOffer(price), POLICY);
    expect(o.shipping).toBe(0);
    expect(o.shippingStatus).toBe("gratuite_annoncee");
    expect(o.shippingNote).toContain("https://example.test/faq");
    const m = phone("fictif-gratuit", price, { shipping: 0, seller: "Boutique test" });
    expect(admissibleEntries(a, [m], T)[0].total).toBe(price);
    expect(topChoices({ ...a, verifiedOnly: true }, [m], T)[0].total).toBe(price);
  });

  it("0,02 € de livraison obligatoire : total au-dessus du plafond, offre écartée (aucune marge arbitraire)", () => {
    const m = phone("fictif-2cts", price, { shipping: 0.02 });
    expect(admissibleEntries(a, [m], T)).toHaveLength(0);
    expect(verifyEntries(a, [m], T)).toHaveLength(0);
    expect(topChoices(a, [m], T)).toHaveLength(0);
  });

  it("vendeur tiers : la règle du vendeur principal ne s'applique jamais", () => {
    const o = applyShippingPolicy(asOffer(price, "Vendeur partenaire"), POLICY);
    expect(o.shipping).toBeNull();
    expect(o.shippingStatus).toBe("inconnue");
  });
});

describe("seuil « supérieur à » strict et observation d'origine intacte", () => {
  it("29 € pile : pas de gratuité ; 29,01 € : gratuité", () => {
    expect(applyShippingPolicy(asOffer(29), POLICY).shipping).toBeNull();
    expect(applyShippingPolicy(asOffer(29.01), POLICY).shipping).toBe(0);
  });
  it("la règle renvoie une copie : l'offre lue n'est jamais réécrite", () => {
    const lue = asOffer(100);
    applyShippingPolicy(lue, POLICY);
    expect(lue.shipping).toBeNull();
  });
});

describe("économie : totaux comparables d'abord", () => {
  const a: Answers = { budget: 500, conditions: ["neuf"], priorities: ["prix"], os: "android" };
  it("une offre à total confirmé passe devant une offre moins chère à livraison inconnue", () => {
    const pool = [phone("fictif-frais-bas", 300, { shipping: null }), phone("fictif-total", 320, { shipping: 0 })];
    const c = topChoices(a, pool, T);
    expect(c[0].model.id).toBe("fictif-total");
    expect(c[1].total).toBeNull();
    expect(c.some((x) => x.datedLead)).toBe(false);
  });
  it("aucun total confirmé : pistes, aucune désignée comme la moins chère", () => {
    const c = topChoices(a, [phone("fictif-f1", 300, { shipping: null }), phone("fictif-f2", 280, { shipping: null })], T);
    expect(c.every((x) => x.datedLead)).toBe(true);
  });
});

import { recommend } from "../src/lib/engine";
describe("« Prix vérifiés uniquement » : détail et compteurs", () => {
  const a: Answers = { budget: 500, conditions: ["neuf"], priorities: ["photo"], os: "android" };
  const pool = [phone("fictif-frais", 300, { shipping: null }), phone("fictif-total", 320, { shipping: 0 })];
  it("mode normal : l'offre à livraison inconnue figure dans le détail, comptée « à vérifier »", () => {
    const r = recommend(a, pool, T);
    expect(r.toVerify).toHaveLength(1);
    expect(r.funnel.a_verifier).toBe(1);
  });
  it("mode strict : ni carte ni compteur pour un total non confirmé", () => {
    const r = recommend({ ...a, verifiedOnly: true }, pool, T);
    expect(r.toVerify).toHaveLength(0);
    expect(r.funnel.a_verifier).toBe(0);
    expect(r.funnel.confirmee).toBe(1);
  });
});
