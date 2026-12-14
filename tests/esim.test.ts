import { describe, expect, it } from "vitest";
import { destinations, filterOffers, publishable, searchCountries, type Provider } from "../src/lib/esim";

// Bornes synthétiques réservées aux tests, jamais importées par le site.
const now=Date.UTC(2026,0,1);
const time=(delta:number)=>new Date(now+delta).toISOString();
const provider:Provider={
  name:"test",hosts:["example.invalid"],
  promotion:{confirmed:false,code:"TEST",terms:"test",startsAt:time(-1000),endsAt:time(1000)},
  plans:[{id:"test",name:"test",countries:["JP","FR"],priceCents:1,dataGB:1,days:1,
    checkedAt:time(0),verified:true,url:"https://example.invalid/",conditions:"test"}]
};
describe("eSIM de voyage",()=>{
  it("retrouve les destinations sans accents, avec alias et codes",()=>{
    expect(new Set(destinations.map(d=>d.code)).size).toBe(249);
    for(const [q,code] of [["etats unis","US"],["Japon","JP"],["Dubai","AE"],["Reunion","RE"],["Bali","ID"]])
      expect(searchCountries(q).map(d=>d.code)).toContain(code);
  });
  it("ne transmet que les promotions actives et confirmées",()=>{
    expect(JSON.stringify(publishable([provider],now))).not.toContain("TEST");
    const approved={...provider,promotion:{...provider.promotion!,confirmed:true}};
    expect(publishable([approved],now)[0].promo?.code).toBe("TEST");
    expect(publishable([approved],now+1000)[0].promo).toBeUndefined();
  });
  it("écarte les offres non vérifiées, périmées, futures ou invalides",()=>{
    for(const patch of [{verified:false},{checkedAt:time(-72*3600000)},{checkedAt:time(1)},{url:"https://example.invalid.test/"},{url:"http://example.invalid/"},{dataGB:0},{priceCents:0},{countries:["ZZ"]}]){
      expect(publishable([{...provider,plans:[{...provider.plans[0],...patch}]}],now)).toEqual([]);
    }
  });
  it("combine les critères et les fournisseurs par prix croissant",()=>{
    const offers=publishable([{...provider,name:"b",plans:[{...provider.plans[0],dataGB:"unlimited",priceCents:2}]},provider],now);
    const c={country:"JP",maxEUR:0,minGB:1,minDays:1};
    expect(filterOffers(offers,c).map(o=>o.provider)).toEqual(["test","b"]);
    expect(filterOffers(offers,{...c,minGB:Infinity}).length).toBe(1);
    expect(filterOffers(offers,{...c,maxEUR:0.01}).length).toBe(1);
    expect(filterOffers(offers,{...c,country:"US"})).toEqual([]);
    expect(filterOffers(offers,{...c,minDays:2})).toEqual([]);
  });
});
