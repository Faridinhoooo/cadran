import { describe, expect, it } from "vitest";
import { alternatives, duelPairs, duelSlug, parseDuel, verdict, type AltCandidate } from "../src/lib/insights";
import { record, stats, type History } from "../src/lib/price-history";
import { securityDeadline } from "../src/lib/support";
import { support, TODAY } from "./fixtures";

const base = { measured: {}, reviews: {}, ram: 8, imported: false };

describe("verdict", () => {
  it("met en avant les atouts démontrés et ne dit jamais une chose et son contraire", () => {
    const v = verdict({
      ...base,
      specs: { chip_score: 80, chip_tier: 4, chip: "Puce X", refresh_hz: 120, width_mm: 70, weight_g: 170, ip: "IP68" },
      security: securityDeadline(support({ security_end: "2033-08-01", security_end_precision: "mois" }), TODAY),
    })!;
    expect(v.headline).toBe("Un haut de gamme qui mise sur un suivi logiciel long et un format compact.");
    expect(v.buyIf.join(" ")).toContain("rapide au quotidien");
    expect(v.avoidIf).toEqual([]);
  });

  it("« jeux exigeants » d'après l'indice jeux mesuré (GPU), pas d'après la gamme", () => {
    const sec = securityDeadline(null, TODAY);
    const tensor = verdict({ ...base, specs: { chip: "Tensor G5", chip_score: 67, chip_tier: 4, chip_gaming: 50, refresh_hz: 120 }, security: sec })!;
    expect(tensor.buyIf.join(" ")).not.toMatch(/jeux exigeants/);
    expect(tensor.buyIf.join(" ")).toMatch(/rapide au quotidien/);
    expect(tensor.avoidIf.join(" ")).toMatch(/partie graphique moyenne dans les tests \(indice jeux 50\/100\)/);
    const elite = verdict({ ...base, specs: { chip: "Snapdragon 8 Elite", chip_score: 91, chip_tier: 5, chip_gaming: 92, refresh_hz: 144 }, security: sec })!;
    expect(elite.buyIf[0]).toBe("tu joues à des jeux exigeants : puce Snapdragon 8 Elite parmi les plus puissantes du marché (indice jeux PickJust 92/100), écran 144 Hz");
    // Puce de rang 5 en général mais GPU en retrait : pas de « jeux exigeants ».
    const cpuOnly = verdict({ ...base, specs: { chip: "Puce Y", chip_score: 86, chip_tier: 5, chip_gaming: 70 }, security: sec })!;
    expect(JSON.stringify(cpuOnly)).not.toMatch(/jeux exigeants/);
  });

  it("une donnée inconnue n'est ni un atout ni un défaut technique", () => {
    const v = verdict({ ...base, specs: { chip_score: 50, chip_tier: 3 }, security: securityDeadline(null, TODAY) })!;
    expect(v.buyIf).toEqual([]);
    expect(v.avoidIf).toEqual(["tu veux une durée de mises à jour garantie : le fabricant n'en publie aucune pour ce modèle"]);
  });

  it("signale l'importation et un suivi terminé", () => {
    const v = verdict({ ...base, imported: true, specs: {}, security: securityDeadline(support({ security_end: "2025-01-01", security_end_precision: "jour" }), TODAY) })!;
    expect(v.avoidIf[0]).toMatch(/correctifs de sécurité est terminée/);
    expect(v.avoidIf.join(" ")).toMatch(/modèle d'importation/);
  });

  it("la photo vient des tests, jamais des mégapixels", () => {
    const sec = securityDeadline(null, TODAY);
    const noTests = verdict({ ...base, specs: { cameras: "200 Mpx principal" }, security: sec });
    expect(JSON.stringify(noTests)).not.toMatch(/photo/);
    const tested = verdict({ ...base, specs: {}, security: sec, reviews: { photo: { verdict: "tres_bon", count: 3, sources: [] } } })!;
    expect(tested.buyIf[0]).toMatch(/jugée très bonne par 3 tests/);
  });
});

const phone = (id: string, price: number | null, chip: number, screen = 6.5, os: "ios" | "android" = "android", form = "classique"): AltCandidate =>
  ({ id, name: id, os, form_factor: form, price, specs: { chip_score: chip, screen_in: screen } });

describe("alternatives", () => {
  const target = phone("cible", 600, 70);
  it("propose moins cher, mieux et plus compact selon les seuils publiés", () => {
    const pool = [target, phone("eco", 480, 64), phone("eco-faible", 300, 40), phone("top", 780, 85), phone("trop-cher", 900, 95), phone("mini", 620, 68, 6.1)];
    const out = alternatives(target, pool);
    expect(out.map((a) => [a.kind, a.model.id])).toEqual([["moins_cher", "eco"], ["mieux", "top"], ["compact", "mini"]]);
    expect(out[0].reason).toBe("120 € de moins au plus bas relevé, puce de niveau proche (indice 64 contre 70).");
  });
  it("ne mélange ni les systèmes ni les pliants", () => {
    expect(alternatives(target, [target, phone("ios", 400, 90, 6.1, "ios"), phone("fold", 500, 80, 6.2, "android", "pliant")])).toEqual([]);
  });
  it("sans prix, seulement l'alternative compacte, sans comparaison de prix", () => {
    const t = phone("cible", null, 70);
    const out = alternatives(t, [t, phone("eco", 300, 66), phone("mini", 300, 66, 6.0)]);
    expect(out.map((a) => [a.kind, a.model.id])).toEqual([["compact", "mini"]]);
    expect(out[0].reason).toBe("Écran de 6″ au lieu de 6,5″, puce de niveau proche (indice 66 contre 70).");
  });
});

describe("duels", () => {
  it("une seule adresse par paire", () => {
    expect(duelSlug("b-phone", "a-phone")).toBe("a-phone-vs-b-phone");
    expect(parseDuel("a-phone-vs-b-phone")).toEqual(["a-phone", "b-phone"]);
    expect(parseDuel("a-vs-a")).toBeNull();
    expect(parseDuel("nimporte-quoi")).toBeNull();
    const pool = [phone("x", 600, 70), phone("y", 480, 64)];
    expect(duelPairs(pool)).toEqual([["x", "y"]]);
  });
});

describe("historique des prix", () => {
  it("ne stocke que les changements, garde le plus bas du jour et ignore les relevés anciens", () => {
    const h: History = {};
    expect(record(h, "c", "neuf", "2026-11-01", 500)).toBe(true);
    expect(record(h, "c", "neuf", "2026-11-02", 500)).toBe(true); // même prix : seule la date du dernier relevé avance
    expect(record(h, "c", "neuf", "2026-11-02", 520)).toBe(false); // plus cher le même jour : ignoré
    expect(record(h, "c", "neuf", "2026-10-30", 400)).toBe(false); // antérieur au dernier relevé
    record(h, "c", "neuf", "2026-11-10", 450);
    record(h, "c", "neuf", "2026-11-20", 480);
    expect(h.c.neuf).toEqual({ points: [["2026-11-01", 500], ["2026-11-10", 450], ["2026-11-20", 480]], last: "2026-11-20" });
    const st = stats(h.c.neuf!);
    expect(st).toMatchObject({ since: "2026-11-01", days: 19, current: 480, lowest: 450, lowestDate: "2026-11-10", atLowest: false, change: -20 });
  });
  it("un prix du jour revenu au niveau précédent fusionne les points", () => {
    const h: History = {};
    record(h, "c", "reconditionne", "2026-11-01", 300);
    record(h, "c", "reconditionne", "2026-11-02", 320);
    record(h, "c", "reconditionne", "2026-11-02", 300);
    expect(h.c.reconditionne!.points).toEqual([["2026-11-01", 300]]);
  });
});
