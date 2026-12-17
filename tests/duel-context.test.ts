import {expect,it} from "vitest";
import {advantage,positioning,transition} from "../src/lib/duelContext";
import {summary,type DuelPhone} from "../src/lib/duelSummary";
import {evidence} from "../src/lib/duelEvidence";

const phone=(id:string):DuelPhone=>({id,name:id,release:"2025",specs:{},months:null,price:null,storage:null,condition:null,reviews:{},evidence:evidence(id,null)});
it("distingue gamme et année dans les deux sens",()=>{
  const mid=positioning("samsung-galaxy-a56-5g","2025-03");
  const high=positioning("samsung-galaxy-s25-ultra","2025-02");
  expect(transition(mid,high,true)).toContain("2025");
  expect(transition(high,mid,true)).toContain("descends");
  expect(transition(mid,positioning("samsung-galaxy-s23-ultra","2023"),true)).toContain("ancien");
  expect(positioning("inconnu").tier).toBeUndefined();
});
it("n’attribue aucun avantage avec la gamme seule",()=>{
  const mid=phone("samsung-galaxy-a56-5g"), high=phone("samsung-galaxy-s25-ultra");
  mid.evidence=high.evidence=undefined;
  expect(summary(mid,high,"general",true).rows.some(r=>r.win)).toBe(false);
  expect(advantage(false)).toBe("");
  expect(advantage(false,2,4)).toBe("Très proches");
});
it("compare les deux Samsung sur le même banc d’essai",()=>{
  const mid=phone("samsung-galaxy-a56-5g"), high=phone("samsung-galaxy-s25-ultra");
  for(const [x,y] of [[mid,high],[high,mid]]){
    const r=summary(x,y,"general",true);
    for(const title of ["Photo","Vidéo"])expect(r.rows.find(row=>row.title===title)).toMatchObject({win:high.name,label:"Avantage majeur"});
  }
});
it("retrouve le grand-angle malgré les intitulés abrégés en production",()=>{
  const a=phone("samsung-galaxy-a26-5g"), b=phone("apple-iphone-17e");
  a.specs.cameras="50 Mpx + 8 Mpx + 2 Mpx";
  b.specs.cameras="48 Mpx Fusion";
  const r=summary(a,b,"general",true);
  expect(r.rows.find(row=>row.title==="Photos de groupe")?.win).toBe(a.name);
  expect(r.rows.find(row=>row.title.includes("objectif principal"))?.win).toBe(b.name);
});

it("réserve le poids au choix explicite de la prise en main",()=>{
  const a=phone("a"), b=phone("b");
  a.specs={weight_g:155};
  b.specs={weight_g:215};
  for(const change of [true,false]){
    expect(summary(a,b,"general",change).advice).not.toMatch(/léger|poids|pèse|prise en main/);
    const hand=summary(a,b,"une_main",change);
    expect(hand.rows[0].title).toBe("Prise en main");
    expect(hand.advice).toContain("léger");
  }
});
