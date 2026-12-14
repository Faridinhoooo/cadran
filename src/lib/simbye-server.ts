import "server-only";
import { unstable_cache } from "next/cache";
import { get } from "node:https";
import { gunzipSync } from "node:zlib";
import { parseSimbye, simbyeHandle, withVariant, type SimbyeVariant } from "./simbye";

// URL privée hors du cache HTTP, des paramètres client et des journaux Next.
const readFeed=unstable_cache(async()=>{
  const url=process.env.AWIN_SIMBYE_FEED_URL?.trim()??"";
  if(!/^https:\/\/ui\.awin\.com\/productdata-darwin-download\/publisher\/3184271\/[a-f0-9]+\/1\/feed\/F4502\.csv\.gz$/.test(url))throw Error("Flux Simbye non configuré");
  const content=await new Promise<Buffer>((resolve,reject)=>{
    const failed=()=>reject(Error("Flux Simbye indisponible"));
    get(url,{signal:AbortSignal.timeout(25000)},res=>{
      if(res.statusCode!==200){res.resume();failed();return;}
      const chunks:Buffer[]=[];
      let bytes=0;
      res.on("data",(chunk:Buffer)=>{
        bytes+=chunk.length;
        if(bytes>2_000_000){failed();res.destroy();return;}
        chunks.push(chunk);
      });
      res.on("end",()=>resolve(Buffer.concat(chunks)));
      res.on("error",failed);
    }).on("error",failed);
  });
  const provider=parseSimbye(gunzipSync(content,{maxOutputLength:12_000_000}).toString("utf8"),new Date().toISOString());
  if(!provider.plans.length)throw Error("Flux Simbye vide ou invalide");
  await linkVariants(provider.plans);
  return provider;
},["simbye-fr-F4502-v2"],{revalidate:43200});

export async function simbyeProviders(){
  if(!process.env.AWIN_SIMBYE_FEED_URL)return [];
  try{return [await readFeed()];}
  catch{console.warn("Catalogue Simbye temporairement indisponible");return [];}
}

// Liste publique des produits de la boutique (/products.json, un seul appel) : identifiant de chaque forfait,
// pour ouvrir directement le bon. En cas d'échec, le lien reste celui de la page produit.
async function linkVariants(plans:{id:string;url:string;priceCents:number}[]){
  const found=new Map<string,SimbyeVariant[]>();
  try{
    for(let page=1;page<=4;page++){
      const res=await fetch("https://simbye.com/products.json?limit=250&page="+page,{signal:AbortSignal.timeout(15000),cache:"no-store"});
      if(!res.ok)break;
      const {products}=await res.json() as {products?:{handle:string;variants:{id:number;sku:string;price:string}[]}[]};
      if(!Array.isArray(products)||!products.length)break;
      for(const p of products)found.set(p.handle,p.variants.map(v=>({id:Number(v.id),sku:String(v.sku),price:Math.round(Number(v.price)*100)})));
      if(products.length<250)break;
    }
  }catch{/* liens produit conservés */}
  for(const p of plans){
    const h=simbyeHandle(p.url);
    if(h&&found.has(h))p.url=withVariant(p.url,p.id,found.get(h)!,p.priceCents);
  }
}
