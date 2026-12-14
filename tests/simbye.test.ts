import {expect,it} from "vitest";
import {parseSimbye} from "../src/lib/simbye";
import {publishable} from "../src/lib/esim";

const header="advertiser_id,advertiser_name,id,availability,price,link,aw_deep_link,product_detail";
const link="https://simbye.com/products/test";
const details=['Coverage countries (ISO):\'JP,KR\'',"Data:'unlimited, 2 GB/day at full speed then 1 Mbps'","Validity:'7 days'","Unlimited:'yes'"];
const row='107814,Simbye,test,in_stock,1.00 EUR,'+link+',https://www.awin1.com/cread.php?awinmid=107814&awinaffid=3184271&ued='+encodeURIComponent(link)+',"'+details.map(d=>'""eSIM:'+d+'""').join(',')+'"';
const read=(s:string)=>publishable([parseSimbye("\uFEFF"+header+"\r\n"+s,new Date(0).toISOString())],0);
it("conserve les pays, le débit réduit et une seule occurrence",()=>{
  const results=read(row+"\n"+row);
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({countries:["JP","KR"],dataGB:"unlimited",days:7,priceCents:100});
  expect(results[0].conditions).toContain("2 Go par jour à pleine vitesse, puis 1 Mbit/s");
});
it.each(["EUR","in_stock","107814","3184271","www.awin1.com","JP,KR","1 Mbps","7 days","simbye.com"])("écarte une ligne incohérente (%s)",key=>{
  expect(read(row.replace(key,"INVALID"))).toHaveLength(0);
});
it("ouvre directement le forfait choisi chez Simbye, seulement si la référence et le prix correspondent",async()=>{
  const {withVariant}=await import("../src/lib/simbye");
  const url="https://www.awin1.com/cread.php?awinmid=107814&awinaffid=3184271&ued="+encodeURIComponent("https://simbye.com/products/esim-algeria");
  const variants=[{id:111,sku:"T1_DZ_1GB_7",price:295},{id:222,sku:"T1_DZ_50GB_30",price:4495}];
  expect(new URL(withVariant(url,"esim-algeria-T1_DZ_50GB_30",variants,4495)).searchParams.get("ued")).toBe("https://simbye.com/products/esim-algeria?variant=222");
  expect(withVariant(url,"esim-algeria-T1_DZ_50GB_30",variants,4400)).toBe(url);
  expect(withVariant(url,"esim-algeria-T1_DZ_99GB_30",variants,4495)).toBe(url);
  expect(withVariant(url,"autre-T1_DZ_50GB_30",variants,4495)).toBe(url);
});
it("n'affiche pas Israël : retiré des couvertures, forfait écarté s'il ne couvre que ce pays",()=>{
  expect(read(row.replace("JP,KR","JP,IL"))[0].countries).toEqual(["JP"]);
  expect(read(row.replace("JP,KR","IL"))).toHaveLength(0);
});
