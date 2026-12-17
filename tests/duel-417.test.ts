import { expect,it } from "vitest";
import { evidence } from "../src/lib/duelEvidence";
import { summary, type DuelPhone } from "../src/lib/duelSummary";
import { drawingGeometry, phoneShape } from "../src/lib/phone-shape";
import { cameraLayout } from "../src/lib/camera-layout";

function phone(id:string,specs:Record<string,unknown>):DuelPhone {
  return {id,name:id,specs,months:null,price:null,storage:null,condition:null,reviews:{},evidence:evidence(id,null)};
}
it("distingue la fluidité de la vidéo de celle de l’écran dans les deux sens",()=>{
  const a=phone("samsung-galaxy-a26-5g",{video:"4K à 30 i/s",refresh_hz:120,screen_tech:"Super AMOLED",cameras:"8 Mpx ultra grand-angle"});
  const b=phone("apple-iphone-17e",{video:"4K à 30/60 i/s",refresh_hz:60,screen_tech:"OLED",cameras:"48 Mpx principal"});
  for(const [x,y] of [[a,b],[b,a]]){
    const r=summary(x,y,"general",true);
    expect(r.rows.find(v=>v.title==="Fluidité en 4K")?.win).toBe(b.name);
    expect(r.rows.find(v=>v.title==="Performances")?.win).toBe(b.name);
    expect(r.rows.find(v=>v.title==="Fluidité de l’écran")?.win).toBe(a.name);
    expect(r.advice).toContain("ultra grand-angle");
    expect(r.advice).not.toContain("noirs plus profonds");
  }
});
it("compare le contraste uniquement si les technologies sont connues",()=>{
  const a=phone("a",{screen_tech:"AMOLED"});
  for(const [tech,win] of [["IPS LCD","a"],["OLED",undefined],[null,undefined]]){
    expect(summary(a,phone("b",{screen_tech:tech}),"general",false).rows.find(r=>r.title==="Contraste de l’écran")?.win).toBe(win);
  }
});
it("n’affiche pas les dimensions fermées comme celles du clapet ouvert",()=>{
  const shape=phoneShape("motorola-razr-60",cameraLayout("motorola-razr-60"));
  expect(drawingGeometry(shape,{height_mm:88,width_mm:74,thickness_mm:16},"clapet")).toMatchObject({heightMm:176,approximate:true});
});
