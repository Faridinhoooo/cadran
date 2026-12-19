// Étape 3 bis — bornes exactes de fraîcheur (à la milliseconde), dates futures, midi heure de Paris,
// date d'observation ≠ date d'import, prix « à partir de » jamais compté comme prix d'une variante.
// Données FICTIVES (example.test) : rien n'est écrit en base.
import { describe, expect, it } from "vitest";
import { isFresh, type OfferLite } from "../src/lib/engine";
import { DATED_RULES, freshness, latestDated, renewLevel, type PriceObservation } from "../src/lib/dated-prices";
import { modelStatus } from "../scripts/prix/reconcilier";
import { checkObservation } from "../scripts/prix/lib";

/** 19-12-2026 à midi, heure de Paris (UTC+1 en décembre) = 11:00 UTC. */
const MIDI_PARIS = new Date("2026-12-19T11:00:00Z");
const DAY = 864e5;
const at = (ms: number) => new Date(MIDI_PARIS.getTime() + ms).toISOString();
const ALL = new Set(["src-a"]);

function obs(observedAt: string, p: Partial<PriceObservation> = {}): PriceObservation {
  return {
    id: `t:fictif-1-128:neuf:a@${observedAt}`, modelId: "fictif-1", storageGb: 128, condition: "neuf", seller: "Vendeur A", platform: null,
    url: "https://example.test/fiche", country: "FR", currency: "EUR", price: 300, shipping: 0, mandatoryFees: 0, stock: "en_stock",
    offerType: "comptant", conditions: null, validUntil: null, observedAt, importedAt: MIDI_PARIS.toISOString(), method: "manuel",
    sourceId: "src-a", proof: "test", variantCheck: "ok", ...p,
  };
}
const offer = (checked_at: string, p: Partial<OfferLite> = {}): OfferLite => ({
  id: "o", condition: "neuf", seller: "Vendeur A", platform: null, price: 300, mandatory_fees: 0, shipping: 0, available: true, checked_at,
  url: "https://example.test/fiche", grade: null, battery_note: null, warranty: null, returns_policy: null, stock: "en_stock",
  shipping_status: "gratuite_annoncee", shipping_note: null, capacity_status: "confirmee", variant_check: "ok", currency: "EUR", price_conditions: null, ...p,
} as OfferLite);

describe("Bornes exactes (midi, heure de Paris)", () => {
  it("72 h pile : offre actuelle ; 72 h + 1 ms : plus actuelle, prix daté", () => {
    expect(isFresh(offer(at(-3 * DAY)), MIDI_PARIS)).toBe(true);
    expect(isFresh(offer(at(-3 * DAY - 1)), MIDI_PARIS)).toBe(false);
    expect(freshness(at(-3 * DAY), MIDI_PARIS)).toBe("actuel");
    expect(freshness(at(-3 * DAY - 1), MIDI_PARIS)).toBe("date");
  });
  it("une offre du 17-12 à 05:38 UTC n'est PAS expirée le 19-12 à midi (≈ 53 h)", () => {
    expect(isFresh(offer("2026-12-17T05:38:28.039Z"), MIDI_PARIS)).toBe(true);
  });
  it("15 j et 20 j : la file de renouvellement bascule à la milliseconde", () => {
    expect(renewLevel(at(-15 * DAY + 1), MIDI_PARIS)).toBe("aucun");
    expect(renewLevel(at(-15 * DAY), MIDI_PARIS)).toBe("a_renouveler");
    expect(renewLevel(at(-20 * DAY + 1), MIDI_PARIS)).toBe("a_renouveler");
    expect(renewLevel(at(-20 * DAY), MIDI_PARIS)).toBe("prioritaire");
  });
  it("30 j inclus : prix daté affichable ; 30 j + 1 ms : historique seulement", () => {
    expect(freshness(at(-DATED_RULES.displayMaxDays * DAY), MIDI_PARIS)).toBe("date");
    expect(latestDated([obs(at(-30 * DAY))], MIDI_PARIS, ALL)?.amount).toBe(300);
    expect(freshness(at(-30 * DAY - 1), MIDI_PARIS)).toBe("historique");
    expect(latestDated([obs(at(-30 * DAY - 1))], MIDI_PARIS, ALL)).toBeNull();
    expect(renewLevel(at(-30 * DAY - 1), MIDI_PARIS)).toBe("hors_delai");
  });
});

describe("Dates futures", () => {
  it("moteur : tolérance d'horloge de 24 h, puis refus", () => {
    expect(isFresh(offer(at(DAY)), MIDI_PARIS)).toBe(true);
    expect(isFresh(offer(at(DAY + 1)), MIDI_PARIS)).toBe(false);
    expect(freshness(at(DAY + 1), MIDI_PARIS)).toBe("futur");
    expect(latestDated([obs(at(DAY + 1))], MIDI_PARIS, ALL)).toBeNull();
  });
  it("saisie : un relevé daté de plus d'une heure dans le futur est refusé (antidatage ou erreur)", () => {
    const src = [{ id: "src-a", label: "A", kind: "revendeur", reuse: "approuvee", basis: "test", conditions: "", scope: "", frequency: "", reviewedAt: null }] as never;
    expect(checkObservation(obs(at(3600e3 + 1)), { sources: src, now: MIDI_PARIS }).errors.join()).toMatch(/futur/);
    expect(checkObservation(obs(at(3600e3)), { sources: src, now: MIDI_PARIS }).errors.join()).not.toMatch(/futur/);
  });
});

describe("Date d'observation ≠ date d'import", () => {
  it("un relevé observé il y a 31 j et importé aujourd'hui reste historique (seule la date du constat compte)", () => {
    const o = obs(at(-31 * DAY), { importedAt: MIDI_PARIS.toISOString() });
    expect(latestDated([o], MIDI_PARIS, ALL)).toBeNull();
  });
});

describe("Couverture : prix « à partir de » (capacité 0)", () => {
  it("un prix de départ sans capacité ne rend pas un modèle tarifé", () => {
    const m = { id: "fictif-1", name: "Fictif", variants: [{ configId: "fictif-1-0", offers: [offer(at(-3600e3), { capacity_status: "prix_de_depart", shipping: null })], observations: [], historyDays: [] }] };
    expect(modelStatus(m, MIDI_PARIS).status).toBe("inconnu");
  });
  it("livraison inconnue : actuel « frais à vérifier », puis jamais daté (total incomplet)", () => {
    const o = obs(at(-3600e3), { shipping: null });
    const m = (when: Date) => modelStatus({ id: "fictif-1", name: "Fictif", variants: [{ configId: "fictif-1-128", offers: when === MIDI_PARIS ? [offer(o.observedAt, { shipping: null })] : [], observations: [o], historyDays: [] }] }, when);
    expect(m(MIDI_PARIS).status).toBe("actuel_frais");
    expect(m(new Date(MIDI_PARIS.getTime() + 11 * DAY)).status).toBe("historique");
  });
});
