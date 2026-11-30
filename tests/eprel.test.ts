// Étiquette énergie UE (EPREL) : rattachement code réglementaire → modèle, sans approximation.
import { describe, expect, it } from "vitest";
import { brandsFor, codeKey, nameKey, parseAnfrModel, parseAppleModelNumbers } from "../scripts/eprel";
import { rawMetric, AUTONOMY_H_PER_MAH, type Answers } from "../src/lib/engine";
import { model, offer, TODAY } from "./fixtures";

describe("Codes réglementaires", () => {
  it("compare les codes Samsung avec ou sans suffixe double SIM", () => {
    expect(codeKey("SM-S947B/DS")).toBe(codeKey("SM-S947B"));
    expect(codeKey("SM-A576B")).toBe("SMA576B");
  });
  it("lit la page Apple d'identification des iPhone", () => {
    const html = `<h2 class="gb-header">iPhone 18 Pro Max</h2><p>Num&eacute;ros de mod&egrave;le&nbsp;: A3473 (&Eacute;tats-Unis), A3716 (Japon), A3717 (autres pays et r&eacute;gions)</p><h2>iPhone 17e</h2><p>Numéros de modèle : A3634</p>`;
    const m = parseAppleModelNumbers(html);
    expect(m.get("iPhone 18 Pro Max")).toEqual(["A3473", "A3716", "A3717"]);
    expect(m.get("iPhone 17e")).toEqual(["A3634"]);
  });
  it("lit un nom ANFR « PIXEL 9a (GTF7P) »", () => {
    expect(parseAnfrModel("PIXEL 9a  (GTF7P)")).toEqual({ name: "PIXEL 9a", codes: ["GTF7P"] });
    expect(parseAnfrModel("IPHONE 12 PRO MAX (A2411 - MGD83F/A)").codes).toContain("A2411");
  });
  it("compare les noms sans marque ni réseau, sans confondre Pro et Pro+", () => {
    expect(nameKey("Galaxy A57 5G")).toBe(nameKey("GALAXY A57"));
    expect(nameKey("REDMI Note 15 Pro+ 5G")).not.toBe(nameKey("REDMI Note 15 Pro 5G"));
  });
  it("associe la marque déclarée aux marques du catalogue", () => {
    expect(brandsFor("Xiaomi")).toEqual(["xiaomi", "redmi", "poco"]);
    expect(brandsFor("SAMSUNG")).toEqual(["samsung"]);
    expect(brandsFor("Marque inconnue")).toEqual([]);
  });
});

describe("Classement autonomie", () => {
  const a: Answers = { budget: 800, conditions: ["neuf"], priorities: ["autonomie"], os: "any" };
  const entry = (specs: Record<string, unknown>, measured: Record<string, unknown> = {}) => {
    const m = model({ id: "x", specs, measured, configs: [{ id: "x-1", storage_gb: 128, ram_gb: 8, offers: [offer({ id: "o", price: 300 })] }] });
    return { model: m, config: m.configs[0], offer: m.configs[0].offers[0], total: 300 };
  };
  it("une mesure de l'étiquette UE est comparée en heures", () => {
    expect(rawMetric("autonomie", entry({ battery_mah: 5000 }, { autonomy_h: 52 }), a, TODAY)).toBe(52);
  });
  it("sans mesure, estimation prudente d'après la capacité (jamais devant une mesure équivalente)", () => {
    const est = rawMetric("autonomie", entry({ battery_mah: 5000 }), a, TODAY)!;
    expect(est).toBeCloseTo(5000 * AUTONOMY_H_PER_MAH * 0.9);
    expect(est).toBeLessThan(5000 * AUTONOMY_H_PER_MAH);
  });
});
