import { expect, it } from "vitest";
import { budgetOptions } from "../src/lib/advice";
import { galaxyRange, videoSources } from "../src/lib/galaxy";
import { topChoices, video4k60, type Answers } from "../src/lib/engine";
import { model, offer, support, TODAY } from "./fixtures";

const ask: Answers = { budget: 300, conditions: ["reconditionne","neuf"], os: "any", priorities: ["fluidite","longevite"] };
function galaxy(name:string, price:number, chip_score:number, year:number, refurb=false) {
  return model({ id:name, name, brand_id:"samsung", specs:{ chip_score, refresh_hz:120 },
    support:support({ security_end:year+"-07-31", security_end_precision:"jour" }),
    configs:[{id:name,storage_gb:128,ram_gb:8,offers:[offer({id:name,price,condition:refurb?"reconditionne":"neuf",shipping:refurb?null:0})]}] });
}
const s = galaxy("Galaxy S23 FE",262,65,2028,true);
const a17 = galaxy("Galaxy A17 5G",279,36,2029);
const a27 = galaxy("Galaxy A27 5G",329,48,2032);

it("garde le S23 FE hors frais comme référence au lieu de basculer sur le A17",()=>{
  const models=[s,a17,a27];
  const b=budgetOptions(ask,models,TODAY)!;
  expect(b.base.model.id).toBe(s.id);
  expect(b.base.total).toBeNull();
  expect(b.base.shown).toBe(262);
  // Étape 2 (échelles fixes) : à 350 €, l'A27 (sécurité jusqu'en 2032 contre 2028, puce 48 contre 65) peut passer
  // devant ; en 4.20.22 la normalisation min–max donnait à l'écart de puce tout l'écart disponible. Le supplément
  // est alors proposé avec son compromis explicite (gain : suivi ; perte : fluidité), jamais présenté comme un gain pur.
  expect(b.options.map(o => [o.next.model.id, o.gains, o.losses])).toEqual([[a27.id, ["longevite"], ["fluidite"]]]);
  expect(topChoices({...ask,budget:300},models,TODAY)[0].model.id).toBe(s.id);
});
it("signale le compromis si le suivi passe avant la fluidité",()=>{
  const priority: Answers = {...ask, priorities:["longevite","fluidite"]};
  const models=[s,a27];
  const b=budgetOptions(priority,models,TODAY)!;
  expect(b.options[0].next.model.id).toBe(a27.id);
  expect(b.options[0].gains).toEqual(["longevite"]);
  expect(b.options[0].losses).toEqual(["fluidite"]);
  expect(b.options[0].next.model.id).toBe(topChoices({...priority,budget:350},models,TODAY)[0].model.id);
});
it("ne suggère aucun supplément sans gain sur la priorité",()=>{
  expect(budgetOptions({...ask, priorities:["fluidite"]},[s,a17,a27],TODAY)?.options).toHaveLength(0);
});
it("sépare la famille, la série et la génération",()=>{
  expect(galaxyRange(a27)).toMatchObject({family:"A",line:"A2x",generation:7});
  expect(galaxyRange(s)).toMatchObject({family:"S",line:"SFE",generation:23});
  expect(galaxyRange({...a17,name:"Galaxy A56 5G"})?.line).toBe("A5x");
  expect(galaxyRange({...s,brand_id:"other"})).toBeNull();
});
it("ne déduit pas la cadence 4K à partir de la 8K ou du 1080p",()=>{
  expect(video4k60({video:"8K à 24 i/s"})).toBe(false);
  expect(video4k60({video:"4K à 30 fps, 1080p à 120 fps"})).toBe(false);
  expect(video4k60(videoSources["samsung-galaxy-s22"])).toBe(true);
});
