import {it,expect} from "vitest";
import {summary,type DuelPhone} from "../src/lib/duelSummary";
import {era,eraNote} from "../src/lib/duelContext";

function phone(id:string,release:string,specs:Record<string,unknown>,months:number|null=null):DuelPhone{
  return {id,name:id,release,months,specs:{weight_g:200,...specs},price:null,storage:null,condition:null,reviews:{}};
}

it("ne classe pas un téléobjectif 5× au-dessus d’un 3×",()=>{
  const a=phone("vivo-x300-pro","2025-10",{optical_zoom:3,cameras:"50 Mpx principal, 50 Mpx téléobjectif 3x"});
  const b=phone("xiaomi-15-ultra","2025-03",{optical_zoom:5,cameras:"50 Mpx principal, 200 Mpx téléobjectif 5x"});
  const zoom=summary(a,b,"zoom",false).rows[0];
  expect(zoom.win).toBe("");
  expect(zoom.body).toContain("Plus fort ne veut pas dire meilleur");
});

it("met en avant les gains concrets et jamais « non renseigné »",()=>{
  const old=phone("samsung-galaxy-s22","2022-02",{chip:"Exynos 2200",chip_score:64,charge_w:25,peak_nits:1300,autonomy_h:40,battery_mah:3700},20);
  const neu=phone("samsung-galaxy-s26","2026-02",{chip:"Exynos 2600",chip_node:"2 nm (Samsung SF2)",chip_score:93,charge_w:45,peak_nits:2600,autonomy_h:50,battery_mah:4300},80);
  const result=summary(old,neu,"general",true);
  const text=result.rows.map(r=>r.body).join(" ")+result.advice;
  expect(text).not.toContain("non renseigné");
  expect(result.advice).toContain("t’apporte vraiment");
  expect(result.advice).toMatch(/recharge plus rapide \(45 W contre 25 W\)/);
  expect(result.advice).toContain("Exynos 2600 (gravée en 2 nm)");
  expect(result.advice).not.toMatch(/étiquette/);
  expect(result.rows.find(r=>r.title==="Lisibilité en plein soleil")?.win).toBe(neu.name);
  expect(result.rows.some(r=>r.title==="Prise en main")).toBe(false);
});

it("resitue un ancien haut de gamme dans son année et n’oppose pas des avis d’époques différentes",()=>{
  const now=new Date("2026-12-17");
  const e=era("apple-iphone-14-pro","2022-09",now)!;
  expect(eraNote("iPhone 14 Pro",e,"en vidéo",true)).toContain("À sa sortie en 2022");
  expect(era("apple-iphone-18-pro","2026-09",now)).toBeNull();
  const old=phone("samsung-galaxy-s23","2023-02",{});
  const neu=phone("samsung-galaxy-s26","2026-02",{});
  old.reviews={photo:{verdict:"tres_bon",count:3,sources:[]}} as DuelPhone["reviews"];
  neu.reviews={photo:{verdict:"correct",count:3,sources:[]}} as DuelPhone["reviews"];
  const result=summary(old,neu,"general",false);
  expect(result.rows.find(r=>r.title==="Photo")?.win).not.toBe(old.name);
  expect(result.advice).toContain("haut de gamme phares de 2023");
});

it("un modèle plus récent mais d’une gamme en dessous ne « répond » pas aux exigences d’un ancien haut de gamme",()=>{
  const old=phone("apple-iphone-13-pro","2021-09",{});
  const cheap=phone("samsung-galaxy-a15-5g","2024-01",{});
  const advice=summary(old,cheap,"general",false).advice;
  expect(advice).toContain("haut de gamme phares de 2021");
  expect(advice).not.toContain("exigences plus élevées");
  expect(advice).toMatch(/a15-5g est plus récent, mais c’est un modèle d’entrée de gamme de 2024/);
});

it("« exigences plus élevées » est réservé à un haut de gamme : un entrée de gamme récent est décrit tel qu’il est",()=>{
  const a15=phone("samsung-galaxy-a15-5g","2024-01",{});
  const a17=phone("samsung-galaxy-a17-5g","2026-01",{});
  const low=summary(a15,a17,"general",false);
  const text=low.advice+" "+low.rows.map(r=>r.body).join(" ");
  expect(text).not.toMatch(/exigences|attentes d’aujourd’hui/);
  expect(low.advice).toMatch(/a17-5g est un modèle d’entrée de gamme de 2026/);
  const s23=phone("samsung-galaxy-s23","2023-02",{});
  const s26=phone("samsung-galaxy-s26","2026-02",{});
  expect(summary(s23,s26,"general",false).advice).toMatch(/haut de gamme de 2026, répond aux exigences plus élevées de son année/);
});
