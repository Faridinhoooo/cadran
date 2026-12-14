// Codes de destination indépendants de la disponibilité des forfaits.
const codes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(" ");
/** Destinations que PickJust n'affiche pas (choix éditorial) : retirées des recherches et des listes de couverture. */
export const hiddenDestinations = new Set(["IL"]);
const names = new Intl.DisplayNames("fr", { type: "region" });
const aliases: Record<string,string> = { RE:"Reunion", US:"USA Etats Unis Amerique", GB:"UK Angleterre Grande Bretagne", AE:"Dubai EAU", KR:"Coree du Sud", TR:"Turquie", ID:"Bali", JP:"Japon Tokyo", ES:"Canaries", CI:"Cote d Ivoire" };
const normalize = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
export const destinations = codes.filter(code => !hiddenDestinations.has(code)).map(code => ({code, name:names.of(code) || code})).sort((a,b)=>a.name.localeCompare(b.name,"fr"));
export function searchCountries(query:string) {
  const q = normalize(query);
  return destinations.filter(({name,code})=>!q || [name,name.replace(/^(la |le |les )/i,""),code,...(aliases[code]?.split(" ") ?? []),aliases[code]||""].some(s=>normalize(s).startsWith(q)));
}

export type Plan = {
  id:string; name:string; countries:string[]; priceCents:number; dataGB:number|"unlimited";
  days:number; url:string; checkedAt:string; verified:boolean; conditions:string;
};
export type Provider = {
  name:string; hosts:string[]; plans:Plan[];
  promotion?:{code:string; confirmed:boolean; startsAt:string; endsAt:string; terms:string};
};
export type Offer = Plan & { provider:string; promo?:{code:string; terms:string} };
export type Criteria = {country:string; maxEUR:number; minGB:number; minDays:number};

// Seules les données publiques validées traversent la frontière serveur / navigateur.
export function publishable(providers:Provider[], now:number):Offer[] {
  const offers:Offer[]=[];
  for(const provider of providers){
    if (!provider || typeof provider.name!=="string" || !provider.name.trim() || !Array.isArray(provider.plans) || !Array.isArray(provider.hosts)) continue;
    const p=provider.promotion;
    const promo=p?.confirmed===true && typeof p.code==="string" && p.code.trim() && typeof p.terms==="string" && p.terms.trim() &&
      Date.parse(p.startsAt)<=now && now<Date.parse(p.endsAt) ? {code:p.code,terms:p.terms} : undefined;
    for(const plan of provider.plans){
      if (!plan || typeof plan.name!=="string" || typeof plan.id!=="string" || !plan.id.trim() ||
        typeof plan.conditions!=="string" || typeof plan.checkedAt!=="string" || !Array.isArray(plan.countries)) continue;
      const age=now-Date.parse(plan.checkedAt);
      if(plan.verified!==true || !(age>=0 && age<72*3600000) || !plan.name.trim() ||
        !Number.isSafeInteger(plan.priceCents) || plan.priceCents<=0 ||
        !Number.isSafeInteger(plan.days) || plan.days<=0 ||
        !(plan.dataGB==="unlimited" || (Number.isFinite(plan.dataGB)&&plan.dataGB>0)) ||
        !plan.countries.length || !plan.countries.every(c=>codes.includes(c))) continue;
      let url:URL;
      try { url=new URL(plan.url); } catch { continue; }
      if(url.protocol!=="https:" || url.username || url.password || !provider.hosts.includes(url.host)) continue;
      const {id,name,countries,priceCents,dataGB,days,checkedAt,conditions}=plan;
      offers.push({id,name,countries,priceCents,dataGB,days,checkedAt,conditions,url:url.href,verified:true,provider:provider.name,promo});
    }
  }
  return offers;
}
export function filterOffers(offers:Offer[], c:Criteria) {
  return offers.filter(o=>(!c.country||o.countries.includes(c.country)) &&
    (!c.maxEUR||o.priceCents<=Math.round(c.maxEUR*100)) &&
    (o.dataGB==="unlimited"||o.dataGB>=c.minGB) && o.days>=c.minDays)
    .sort((a,b)=>a.priceCents-b.priceCents || b.days-a.days || a.provider.localeCompare(b.provider,"fr"));
}

export function simbyePrice(cents:number) {
  return Math.round(cents*85/100);
}
export function travelGB(days:number, dailyMB:number) {
  return Math.ceil(days*dailyMB/1000);
}
