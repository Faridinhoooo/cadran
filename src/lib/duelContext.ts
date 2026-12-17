// Positionnement éditorial des familles à leur sortie. Ne sert jamais de note technique.
const segments = ["Entrée de gamme","Milieu de gamme","Milieu de gamme supérieur","Haut de gamme"];
const ranges: [RegExp,number][] = [
  [/^(samsung-galaxy-a[01]|motorola-moto-(e|g[013])|redmi-(?!note)|poco-c|realme-note|oppo-a(?!\d+-pro)|honor-400-smart)/,0],
  [/^(samsung-galaxy-(a|xcover)|motorola-moto-|redmi-note|poco-[mx]|google-pixel-\d+a|sony-xperia-10-|honor-.*lite|oppo-(a|reno\d+-f)|nothing-phone-\d[ab]|realme-\d|oneplus-nord)/,1],
  [/^(apple-iphone-(se-|\d+e$)|samsung-galaxy-.*-fe|xiaomi-\d+t|motorola-edge-|honor-\d|oppo-reno|poco-f|realme-gt-\d+t|oneplus-\d+r$)/,2],
  [/^(apple-iphone-|samsung-galaxy-[sz]|google-pixel-|asus-|honor-magic|motorola-(razr|signature)|nothing-phone-3$|oneplus-\d|oppo-find-|realme-gt-|sony-xperia-1-|vivo-x|xiaomi-)/,3]
];

export function positioning(id:string, release?:string|null) {
  const tier=ranges.find(([pattern])=>pattern.test(id))?.[1];
  const year=release && /^\d{4}/.test(release)?Number(release.slice(0,4)):null;
  return {tier,year,label:tier===undefined?"":segments[tier]};
}

type Position=ReturnType<typeof positioning>;
export function transition(from:Position,to:Position,owned:boolean) {
  if(from.tier===undefined || to.tier===undefined) return "";
  const gap=to.tier-from.tier;
  const years=from.year && to.year ? to.year-from.year : null;
  if(!owned) return gap?"Ces deux téléphones ne visent pas la même gamme.":"";
  if(gap>0){
    if(years===0) return "Les deux sont sortis en "+from.year+". C’est surtout une montée en gamme.";
    if(years!==null && years<0) return "Tu montes en gamme avec un modèle plus ancien. Vérifie la durée des mises à jour restantes.";
    if(years!==null && years>=2) return "Tu montes en gamme et passes à un modèle sorti "+years+" ans plus tard.";
    return "Tu montes en gamme.";
  }
  if(gap<0) return years!==null && years>0?"Tu passes à un modèle plus récent, mais d’une gamme inférieure.":"Tu descends en gamme.";
  return years!==null && years>=2?"Tu restes dans la même gamme avec un modèle sorti "+years+" ans plus tard.":"";
}

// Seuils de lecture PickJust, propres à chaque mesure. Une valeur absente ne signifie jamais égalité.
export function advantage(win:boolean,delta?:number,close=0,clear=Infinity,major=Infinity){
  if(!win) return delta!==undefined && delta<=close?"Très proches":"";
  if(delta!==undefined && delta>=major) return "Avantage majeur";
  if(delta!==undefined && delta>=clear) return "Net avantage";
  return "Avantage";
}
