import { destinations, hiddenDestinations, type Provider } from "./esim";

// CSV Awin Google. Les champs product_detail contiennent eux-mêmes des virgules et guillemets.
function fields(line:string){
  const values:string[]=[];
  let field="", quoted=false;
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(c==='"'){
      if(quoted && line[i+1]==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(c==="," && !quoted){values.push(field);field="";}
    else field+=c;
  }
  return quoted?[]:[...values,field];
}

export function parseSimbye(csv:string,checkedAt:string):Provider {
  const provider:Provider={name:"Simbye",hosts:["www.awin1.com"],plans:[]};
  const [header,...lines]=csv.trim().split(/\r?\n/);
  const keys=fields(header);
  const ids=new Set<string>();
  for(const line of lines){
    const row=fields(line);
    if(row.length!==keys.length) continue;
    const get=(key:string)=>row[keys.indexOf(key)]??"";
    const id=get("id");
    if(get("advertiser_id")!=="107814"||get("advertiser_name")!=="Simbye"||get("availability")!=="in_stock"||
       !/^[\w-]+$/.test(id)||ids.has(id)||get("expiration_date")||get("sale_price"))continue;
    const price=/^(\d+)\.(\d{2}) EUR$/.exec(get("price"));
    const link=get("link");
    if(!price||!/^https:\/\/simbye\.com\/products\/[a-z0-9-]+$/.test(link))continue;
    const url=new URL("https://www.awin1.com/cread.php");
    url.searchParams.set("awinmid","107814");
    url.searchParams.set("awinaffid","3184271");
    url.searchParams.set("ued",link);
    if(url.href!==get("aw_deep_link"))continue;
    const detail=new Map(Array.from(get("product_detail").matchAll(/"eSIM:([^:]+):'([^']*)'"/g),m=>[m[1],m[2]]));
    const days=/^(\d+) days?$/.exec(detail.get("Validity")??"");
    const countries=(detail.get("Coverage countries (ISO)")??"").split(",").filter(c=>!hiddenDestinations.has(c));
    const data=detail.get("Data")??"";
    const fixed=/^(\d+) GB$/.exec(data);
    const unlimited=/^unlimited, (\d+) GB(\/day)? at full speed then (\d+) (Mbps|kbps)$/.exec(data);
    if(!days||(!fixed&&!unlimited)||!countries.length||detail.get("Unlimited")!==(fixed?"no":"yes")||
       !countries.every(c=>destinations.some(d=>d.code===c)))continue;
    const name=countries.length===1?destinations.find(d=>d.code===countries[0])!.name:"Multi-pays · "+countries.length+" destinations";
    const network=detail.get("Network");
    const phone=detail.get("Phone number");
    const conditions=[
      unlimited?unlimited[1]+" Go"+(unlimited[2]?" par jour":" au total")+" à pleine vitesse, puis "+unlimited[3]+(unlimited[4]==="Mbps"?" Mbit/s":" kbit/s")+".":"",
      network==="5G"||network==="4G"?network:"",
      detail.get("Hotspot / tethering")==="yes"?"Partage de connexion":"",
      phone==="no"?"Sans numéro":phone&&/^\+\d+$/.test(phone)?"Numéro "+phone+" inclus":""
    ].filter(Boolean).join(" · ");
    provider.plans.push({id,name,countries,days:Number(days[1]),dataGB:fixed?Number(fixed[1]):"unlimited",
      priceCents:Number(price[1])*100+Number(price[2]),url:url.href,verified:true,checkedAt,conditions});
    ids.add(id);
  }
  return provider;
}

export interface SimbyeVariant { id:number; sku:string; price:number }

/**
 * Lien direct vers le forfait choisi : la page produit Simbye regroupe tous les volumes d'un pays ;
 * « ?variant= » ouvre le bon. Ajouté seulement si la référence (SKU) et le prix du flux correspondent.
 */
export function withVariant(url:string,offerId:string,variants:SimbyeVariant[],priceCents:number):string{
  const awin=new URL(url);
  const ued=awin.searchParams.get("ued")??"";
  const handle=/^https:\/\/simbye\.com\/products\/([a-z0-9-]+)$/.exec(ued)?.[1];
  if(!handle||!offerId.startsWith(handle+"-"))return url;
  const sku=offerId.slice(handle.length+1);
  const v=variants.find(x=>x.sku===sku&&x.price===priceCents&&Number.isSafeInteger(x.id)&&x.id>0);
  if(!v)return url;
  awin.searchParams.set("ued",ued+"?variant="+v.id);
  return awin.href;
}

export function simbyeHandle(url:string):string|null{
  return /^https:\/\/simbye\.com\/products\/([a-z0-9-]+)$/.exec(new URL(url).searchParams.get("ued")??"")?.[1]??null;
}
