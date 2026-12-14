import {it,expect} from "vitest";
import {simbyePrice,travelGB,searchCountries} from "../src/lib/esim";
import {travelGuides} from "../src/lib/travel-guides";
it("arrondit la remise au centime",()=>{
  expect(simbyePrice(999)).toBe(849);
  expect(simbyePrice(1000)).toBe(850);
  expect(simbyePrice(10)).toBe(9);
});
it("dimensionne les trois voyages sans arrondir en dessous",()=>{
  expect(travelGB(14,250)).toBe(4);
  expect(travelGB(7,750)).toBe(6);
  expect(travelGB(10,750)).toBe(8);
});
it("chaque guide pointe vers son pays",()=>{
  for(const g of travelGuides)expect(searchCountries(g.name)[0]?.code).toBe(g.code);
});
import {destinations as allDestinations} from "../src/lib/esim";
it("Israël n'est pas proposé comme destination",()=>{
  expect(allDestinations.some(d=>d.code==="IL")).toBe(false);
  expect(searchCountries("Isra")).toHaveLength(0);
});
