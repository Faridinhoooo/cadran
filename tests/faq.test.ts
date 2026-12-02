import { describe, expect, it } from "vitest";
import { buildFaq, du, le } from "../src/lib/faq";

describe("questions fréquentes", () => {
  it("accorde l'article au nom du modèle", () => {
    expect([le("iPhone 13"), du("iPhone 13"), le("Galaxy S22+"), du("Galaxy S22+")]).toEqual(["l'iPhone 13", "de l'iPhone 13", "le Galaxy S22+", "du Galaxy S22+"]);
  });
  it("répond seulement avec les données connues", () => {
    const faq = buildFaq({
      name: "Galaxy S22+", brand: "Samsung", release: "février 2022", net5g: "oui", priceNew: null, priceRefurb: "389 € (Back Market · frais inclus)",
      specs: { weight_g: 195, screen_in: 6.6, screen_tech: "Dynamic AMOLED 2X", refresh_hz: 120, cameras: "50 Mpx + 10 Mpx + 12 Mpx", optical_zoom: 3, battery_mah: 4500, charge_w: 45, chip: "Snapdragon 8 Gen 1" },
    });
    const a = Object.fromEntries(faq.map((f) => [f.q, f.a]));
    expect(a["Quel est le prix du Galaxy S22+ ?"]).toContain("reconditionné à partir de 389 €");
    expect(a["Quelle est la date de sortie du Galaxy S22+ ?"]).toBe("Le Galaxy S22+ est sorti en février 2022.");
    expect(a["Quel est le poids du Galaxy S22+ ?"]).toBe("Le Galaxy S22+ pèse 195 g.");
    expect(a["Le Galaxy S22+ est-il compatible avec la 5G ?"]).toBe("Oui, le Galaxy S22+ est compatible avec la 5G.");
    expect(a["Combien d'appareils photo a le Galaxy S22+ ?"]).toBe("Le Galaxy S22+ a 3 appareils photo à l'arrière : 50 Mpx + 10 Mpx + 12 Mpx. Zoom optique 3x.");
    expect(a["Quelle est la batterie du Galaxy S22+ ?"]).toBe("Le Galaxy S22+ a une batterie de 4 500 mAh, rechargeable jusqu'à 45 W en filaire.");
  });
  it("n'invente rien quand une donnée manque", () => {
    const faq = buildFaq({ name: "iPhone 13", brand: "Apple", release: null, net5g: null, priceNew: null, priceRefurb: null, specs: {} });
    expect(faq.map((f) => f.q)).toEqual(["Quel est le prix de l'iPhone 13 ?"]);
    expect(faq[0].a).toContain("pas d'offre vérifiée");
  });
});
