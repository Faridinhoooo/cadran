// Google Store : nouveau balisage du prix constaté le 19-12-2026 (bloc pricing_price_base, sans data-test="price").
import { describe, expect, it } from "vitest";
import { parseGoogleStorePage } from "../scripts/import";

const page = (title: string, price: string) =>
  `<html><title>${title}</title><div data-test-id="pricing_price_base" class="xedqh" aria-hidden="false"><div class="ebuOQ"><div class="dmlTCe" data-component-name='text'><div class=FSM3Ab data-component-name="rich_text">À partir de ${price} €</div></div></div></div><p>Livraison standard gratuite</p></html>`;

describe("Google Store, balisage 2026-12", () => {
  it("lit le prix de départ (jamais attribué à une capacité)", () => {
    expect(parseGoogleStorePage(page("Le Google Pixel 11 : raffiné jusqu'aux bords", "999"), "Pixel 11")).toEqual({ price: 999, freeShipping: true });
    expect(parseGoogleStorePage(page("Découvrez les Google Pixel 11 Pro et 11 Pro XL | Google Store FR", "1\u202f199"), "Pixel 11 Pro")).toEqual({ price: 1199, freeShipping: true });
  });
  it("refuse une page d'un autre modèle", () => {
    expect(parseGoogleStorePage(page("Pixel 10 avec Gemini", "799"), "Pixel 11")).toBeNull();
  });
});
