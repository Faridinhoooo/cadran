import { describe, expect, it } from "vitest";
import { applyShippingPolicy, loadShippingPolicies } from "../scripts/shipping";

const base = { seller: "Xiaomi", price: 249, shipping: null as number | null, shippingStatus: "inconnue", shippingNote: null as string | null };
const xiaomi = { seller: "Xiaomi", freeFrom: 69, quote: "", url: "https://www.mi.com/fr/support/faq/details/KA-07864/", checked_at: "2026-12-03" };

describe("conditions de livraison officielles", () => {
  it("rend la livraison gratuite au-dessus du seuil, avec la source", () => {
    const o = applyShippingPolicy(base, xiaomi);
    expect(o.shipping).toBe(0);
    expect(o.shippingStatus).toBe("gratuite_annoncee");
    expect(o.shippingNote).toContain("KA-07864");
  });
  it("ne change rien sous le seuil, pour un vendeur tiers, ou si la livraison est déjà connue", () => {
    expect(applyShippingPolicy({ ...base, price: 68.99 }, xiaomi).shipping).toBeNull();
    expect(applyShippingPolicy({ ...base, seller: "Vendeur tiers" }, xiaomi).shipping).toBeNull();
    expect(applyShippingPolicy({ ...base, shipping: 4.99, shippingStatus: "payante" }, xiaomi).shipping).toBe(4.99);
    expect(applyShippingPolicy(base, undefined)).toBe(base);
  });
  it("le fichier versionné couvre Samsung (sans minimum) et Xiaomi (69 €)", () => {
    const p = loadShippingPolicies();
    expect(p["samsung-fr"].freeFrom).toBe(0);
    expect(p["xiaomi-fr"].freeFrom).toBe(69);
    expect(Object.keys(p).some((k) => k.startsWith("_"))).toBe(false);
  });
});
