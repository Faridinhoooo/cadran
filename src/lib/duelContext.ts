// Positionnement éditorial des familles à leur sortie. Ne sert jamais de note technique.
const segments = ["Entrée de gamme","Milieu de gamme","Milieu de gamme supérieur","Haut de gamme"];
const ranges: [RegExp,number][] = [
  [/^(samsung-galaxy-a[01]|motorola-moto-(e|g[013])|redmi-(?!note)|poco-c|realme-(note|c)|oppo-a(?!\d+-pro)|honor-400-smart|honor-x[5-7]|nokia-c|vivo-y)/,0],
  [/^(samsung-galaxy-(a|xcover)|motorola-moto-|redmi-note|poco-[mx]|google-pixel-\d+a|sony-xperia-10-|honor-.*lite|honor-x[89]|oppo-(a|reno\d+-f)|nothing-phone-\d[ab]|realme-(\d|p)|oneplus-nord|nokia-)/,1],
  [/^(apple-iphone-(se-|\d+e$)|samsung-galaxy-.*-fe|xiaomi-\d+t|xiaomi-\d+-lite|vivo-x\d+-fe|vivo-v|motorola-(edge-|thinkphone)|honor-\d|oppo-reno|poco-f|realme-gt-\d+t|oneplus-\d+r$|nothing-phone-2$)/,2],
  [/^(apple-iphone-|samsung-galaxy-[sz]|google-pixel-|asus-|honor-magic|motorola-(razr|signature)|nothing-phone-3$|oneplus-(\d|open)|oppo-find-|realme-gt-|sony-xperia-[15]-|vivo-x|xiaomi-)/,3]
];
// Dans le haut de gamme, les versions Pro, Ultra ou Pro Max sont au-dessus du modèle de base (photo, zoom, finitions).
const premium=/-(pro|ultra|pro-max|pro-xl|ultimate)(-5g)?$|^(oppo-find-x\d+-(pro|ultra)|honor-magic\d+-pro|vivo-x\d+-(pro|ultra))/;
const flexible=/fold|flip|razr|trifold|rog-phone/;

export function positioning(id:string, release?:string|null) {
  const tier=ranges.find(([pattern])=>pattern.test(id))?.[1];
  const year=release && /^\d{4}/.test(release)?Number(release.slice(0,4)):null;
  const top=tier===3 && premium.test(id) && !flexible.test(id);
  // rank : niveau fin (0 à 3,5), utilisé pour juger l’écart quand aucun test ne compare les deux modèles.
  return {tier,year,top,rank:tier===undefined?undefined:tier+(top?0.5:0),label:tier===undefined?"":segments[tier]};
}

// Écart de gamme assez net pour trancher la photo et la vidéo sans test commun.
// Plus l’écart de gamme est grand, plus le modèle haut placé peut être ancien et rester devant.
export function rangeGap(a:ReturnType<typeof positioning>,b:ReturnType<typeof positioning>,sameBrand:boolean){
  if(a.rank===undefined || b.rank===undefined || a.rank===b.rank) return null;
  const high:"a"|"b"=a.rank>b.rank?"a":"b";
  const [hi,lo]=high==="a"?[a,b]:[b,a];
  const gap=hi.rank!-lo.rank!;
  const older=hi.year!==null && lo.year!==null ? lo.year-hi.year : 0;
  if(gap<1 && !sameBrand) return null;
  if(older>2*gap-1) return null;
  return {high,gap,older};
}

// Un avis de presse juge un téléphone face aux modèles de son année. Au-delà de deux ans, on le resitue.
export function era(id:string,release?:string|null,now=new Date()){
  const p=positioning(id,release);
  if(p.year===null || p.tier===undefined) return null;
  const age=now.getFullYear()-p.year;
  if(age<2) return null;
  return {...p,age};
}
export function eraNote(name:string,e:NonNullable<ReturnType<typeof era>>,topic:string,excellent:boolean){
  const when="À sa sortie en "+e.year;
  if(e.tier===3) return excellent
    ? when+", le "+name+" comptait parmi les meilleurs haut de gamme "+topic+". Il reste un très bon téléphone aujourd’hui, même si les modèles récents placent la barre plus haut."
    : when+", le "+name+" faisait partie des haut de gamme. Il reste un bon téléphone aujourd’hui, même si les modèles récents placent la barre plus haut.";
  return when+", le "+name+" était "+(e.tier===0?"un modèle d’entrée de gamme":"un "+e.label.toLowerCase())+". Les modèles récents de cette gamme placent la barre plus haut.";
}

// Même lignée : identifiants identiques au numéro de génération près (Galaxy S25 Ultra → S26 Ultra, Redmi 15 → 17).
export function lineage(idA:string,idB:string,releaseA?:string|null,releaseB?:string|null){
  const parse=(id:string)=>{const m=/^(.*?)(\d+)(.*)$/.exec(id.replace(/-5g$/,"")); return m?{family:m[1]+"#"+m[3],generation:Number(m[2])}:null;};
  const x=parse(idA),y=parse(idB);
  if(!x || !y || x.family!==y.family || x.generation===y.generation || Math.abs(x.generation-y.generation)>5) return null;
  const newer:"a"|"b"=x.generation>y.generation?"a":"b";
  const year=(r?:string|null)=>r && /^\d{4}/.test(r)?Number(r.slice(0,4)):null;
  const [ya,yb]=[year(releaseA),year(releaseB)];
  const years=ya!==null && yb!==null ? Math.abs(ya-yb) : null;
  // Un numéro plus élevé mais une sortie plus ancienne : on ne parle pas de génération.
  if(ya!==null && yb!==null && ya!==yb && (ya>yb?"a":"b")!==newer) return null;
  // Générations intermédiaires (S24 → S26 : le S25 entre les deux).
  const [lo,hi]=[Math.min(x.generation,y.generation),Math.max(x.generation,y.generation)];
  return {newer,years,steps:hi-lo,between:Array.from({length:hi-lo-1},(_,k)=>lo+1+k),generation:hi};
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
