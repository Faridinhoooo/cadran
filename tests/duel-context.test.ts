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
// Étape 2 : la gamme seule ne prouve rien en photo ni en vidéo (en 4.20.22, deux fiches vides donnaient « Avantage
// majeur » au S25 Ultra au seul titre de sa gamme). Sans test commun, seul l'équipement publié peut départager.
it("sans test commun, ne tranche la photo et la vidéo que sur l’équipement publié, jamais sur la seule gamme",()=>{
  const mid=phone("samsung-galaxy-a56-5g"), high=phone("samsung-galaxy-s25-ultra");
  mid.evidence=high.evidence=undefined;
  const empty=summary(mid,high,"general",true);
  for(const title of ["Photo","Vidéo"]) expect(empty.rows.find(r=>r.title===title)?.win??"").toBe("");
  expect(JSON.stringify(empty)).not.toMatch(/comme le veut sa gamme|écart de gamme suffit/);
  high.specs={optical_zoom:5,ois:true,video:"8K à 30 i/s, 4K à 60 i/s",cameras:"200 Mpx + 50 Mpx ultra grand-angle + téléobjectif"};
  mid.specs={optical_zoom:1,ois:false,video:"4K à 30 i/s",cameras:"50 Mpx principal"};
  const rows=summary(mid,high,"general",true).rows;
  for(const title of ["Photo","Fluidité en 4K"]) expect(rows.find(r=>r.title===title)).toMatchObject({win:high.name});
  expect(rows.find(r=>r.title==="Photo")?.body).toContain("Aucun test ne compare directement");
  expect(rows.find(r=>r.title==="Photo")?.body).toContain("téléobjectif");
  expect(advantage(false)).toBe("");
  expect(advantage(false,2,4)).toBe("Très proches");
});
it("ne laisse pas un ancien haut de gamme écraser un modèle récent",()=>{
  const old=phone("apple-iphone-12-pro"), recent=phone("apple-iphone-17e");
  old.release="2020"; old.evidence=recent.evidence=undefined;
  const rows=summary(old,recent,"general",false).rows;
  expect(rows.find(r=>r.title==="Photo")?.win??"").toBe("");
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
