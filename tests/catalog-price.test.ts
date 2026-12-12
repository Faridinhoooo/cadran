import { describe, expect, it } from "vitest";
import { catalogPrice, inPriceBand } from "../src/lib/catalog-price";

describe("Prix du catalogue", () => {
  it.each([[400,0],[400.01,1],[800,1],[800.01,2]])("classe %s € dans une seule gamme", (price, expected) => {
    const bands = [[0,400],[400,800],[800,Infinity]];
    expect(bands.map(([min,max])=>inPriceBand(price,min,max))).toEqual(bands.map((_,i)=>i===expected));
  });
  it("applique le budget au seul état choisi", () => {
    const m = {minNew: 599, minRefurb: 349};
    expect(inPriceBand(catalogPrice(m,"neuf"),0,400)).toBe(false);
    expect(inPriceBand(catalogPrice(m,"neuf"),400,800)).toBe(true);
    expect(inPriceBand(catalogPrice(m,"reconditionne"),0,400)).toBe(true);
    expect(catalogPrice(m)).toBe(349);
  });
  it("exclut une offre manquante même sans plafond", () => {
    expect(inPriceBand(catalogPrice({minNew:null,minRefurb:999},"neuf"),800,Infinity)).toBe(false);
  });
});
