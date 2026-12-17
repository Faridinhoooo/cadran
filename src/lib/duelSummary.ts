import { positioning, transition, advantage } from "./duelContext";
import { elide } from "./elide";
export { elide };
import { CONDITION_LABELS, video4k60 } from "./engine";
import { euros, specText, storageLabel } from "./format";
import { reviewSign, verdictLabel, type Aspect, type PressReviews } from "./reviews";

export type DuelPhone = {
  evidence?: ReturnType<typeof import("./duelEvidence").evidence>;
  release?: string | null;
  id: string;
  name: string;
  specs: Record<string, unknown>;
  months: number | null;
  reviews: PressReviews;
  price: number | null;
  storage: number | null;
  condition: string | null;
};

type Side = "a" | "b" | null;
type Criterion = { key: string; title: string; side: Side; body: string; benefit: string };
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? v : null;
const str = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null;
const ahead = (a: number | null, b: number | null, threshold = 0): Side =>
  a === null || b === null || Math.abs(a - b) <= threshold ? null : a > b ? "a" : "b";

export function summary(a: DuelPhone, b: DuelPhone, priority: string, change: boolean) {
  const pair = (left: string | null, right: string | null) =>
    `${a.name} (${left ?? "non renseigné"}) et ${b.name} (${right ?? "non renseigné"}).`;
  const specs = (key: string) => [num(a.specs[key]), num(b.specs[key])] as const;
  const facts = (key: string, left: number | null, right: number | null) =>
    pair(left === null ? null : specText(key, left), right === null ? null : specText(key, right));
  const posA=positioning(a.id,a.release),posB=positioning(b.id,b.release);
  const different=posA.tier!==undefined && posB.tier!==undefined && posA.tier!==posB.tier;
  const press = (aspect: Aspect) => {
    const [left, right] = [a.reviews[aspect], b.reviews[aspect]];
    const describe = (review: typeof left) => review && `${verdictLabel(review.verdict).toLowerCase()} d’après ${review.count} tests`;
    const side = !different && left && right && left.verdict !== "partage" && right.verdict !== "partage"
      ? ahead(reviewSign(left.verdict), reviewSign(right.verdict)) : null;
    return { side, body: `Avis des tests pour ${pair(describe(left) ?? null, describe(right) ?? null)}` };
  };
  const [za, zb] = specs("optical_zoom");
  const hasLens=(p:DuelPhone)=>["samsung-galaxy-s25-ultra","samsung-galaxy-s23-plus","samsung-galaxy-s23"].includes(p.id) || /téléobjectif|périscop/i.test(String(p.specs.cameras));
  const zoomSide = (za && za>1 && !hasLens(a)) || (zb && zb>1 && !hasLens(b)) ? null : ahead(za, zb,0.2);
  const photo = press("photo");
  const video = press("video");
  const [va, vb] = [str(a.specs.video), str(b.specs.video)];
  const fastA = video4k60(a.specs), fastB = video4k60(b.specs);
  const [wa, wb] = specs("weight_g");
  const [xa, xb] = specs("width_mm");
  const weightSide = ahead(wb, wa, 5);
  const widthSide = ahead(xb, xa, 1);
  const formatSide = weightSide && widthSide && weightSide !== widthSide ? null : weightSide ?? widthSide;
  const [ha, hb] = specs("autonomy_h");
  const [ba, bb] = specs("battery_mah");
  const autonomy = press("autonomie");
  const measured = ha !== null && hb !== null;
  const [ga, gb] = specs("chip_gaming");
  const formatOffer = (phone: DuelPhone) => {
    if (phone.price === null) return null;
    const label = CONDITION_LABELS[phone.condition as keyof typeof CONDITION_LABELS];
    return [euros(phone.price), phone.storage ? storageLabel(phone.storage) : null, label].filter(Boolean).join(", ");
  };
  const comparable = a.price !== null && b.price !== null && !!a.storage && a.storage === b.storage
    && !!a.condition && a.condition === b.condition && Object.hasOwn(CONDITION_LABELS, a.condition);

  const rows: Criterion[] = [
    { key: "photo", title: "Photo et zoom", side: photo.side,
      body: `Zoom optique annoncé pour ${pair(za === null ? null : `${za}×`, zb === null ? null : `${zb}×`)} ${photo.body}`,
      benefit: photo.side ? "la photo d’après les tests" : "le zoom optique pour les sujets éloignés" },
    { key: "video", title: "Vidéo", side: video.side,
      body: "",
      benefit: "le rendu vidéo d’après les tests" },
    { key: "une_main", title: "Prise en main", side: formatSide,
      body: `Poids pour ${facts("weight_g", wa, wb)} Largeur pour ${facts("width_mm", xa, xb)}`
        + (weightSide && widthSide && weightSide !== widthSide ? " Le modèle le plus étroit est aussi le plus lourd." : ""),
      benefit: widthSide ? "un téléphone moins large" : "un téléphone plus léger en main" },
    { key: "longevite", title: "Mises à jour de sécurité", side: ahead(a.months, b.months, 5),
      body: `Suivi restant pour ${pair(a.months === null ? null : `${a.months} mois`, b.months === null ? null : `${b.months} mois`)}`,
      benefit: "des mises à jour de sécurité plus longtemps" },
    { key: "autonomie", title: "Autonomie", side: measured ? ahead(ha, hb, 1) : null,
      body: `${measured ? `Autonomie selon l’étiquette énergie UE pour ${pair(`${ha} h`, `${hb} h`)}`
        : `Capacité annoncée pour ${facts("battery_mah", ba, bb)} L’endurance dépend aussi de la consommation du téléphone.`} ${autonomy.body}`,
      benefit: "plus d’autonomie" },
    { key: "jeux", title: "Jeux 3D", side: ahead(ga, gb, 4),
      body: `Indice graphique PickJust sur 100 pour ${pair(ga === null ? null : String(ga), gb === null ? null : String(gb))} La fluidité en jeu dépend aussi des réglages et de la chauffe.`,
      benefit: "la puissance graphique en jeu" },
    { key: "prix", title: "Prix", side: comparable ? ahead(b.price, a.price) : null,
      body: `Offres relevées pour ${pair(formatOffer(a), formatOffer(b))} ${comparable
        ? "La capacité et l’état correspondent."
        : "Pour trancher sur le prix, il faut une offre de même capacité et de même état pour chacun."}`,
      benefit: "un prix d’achat plus bas" },
  ];

  const better = (side:Side) => side === "a" ? a.name : b.name;
  rows[0].title="Photo";
  rows[0].body=photo.side ? "Les tests photo donnent l’avantage au "+better(photo.side)+" dans l’ensemble." : "Les essais disponibles ne permettent pas de départager ces téléphones en photo.";
  const both60 = fastA && fastB;
  rows[1].body = (both60
    ? "Les deux filment en 4K à 60 images par seconde. Le débit, le traitement de l’image et la stabilisation peuvent changer le rendu, surtout en mouvement ou le soir."
    : va && vb && fastA !== fastB ? `Le ${fastA?a.name:b.name} propose la 4K à 60 images par seconde ou plus. Ce mode est utile pour filmer du sport ou ralentir un mouvement. Il ne garantit pas une meilleure image.`
    : va && vb ? (va===vb ? "Les deux annoncent le même mode vidéo ("+va+"). La stabilisation et le traitement de l’image peuvent pourtant varier." : `Modes annoncés pour ${pair(va,vb)}`)
    : "Les modes vidéo des deux appareils ne sont pas assez documentés pour les comparer.")
    + (video.side ? " Les tests vidéo sont globalement plus favorables au "+better(video.side)+"."
      : " Les tests disponibles ne permettent pas de départager la qualité d’image.");
  if (weightSide && wa && wb) {
    rows[2].body = change ? `Tu passes de ${wa} à ${wb} g. C’est ${Math.abs(wa-wb)} g de ${wb<wa?"moins":"plus"} en main, un écart qui compte quand tu lis longtemps.`
      : `Le ${better(weightSide)} pèse ${Math.abs(wa-wb)} g de moins. Tu le remarqueras surtout si tu lis longtemps à une main.`;
    if(widthSide && widthSide!==weightSide) rows[2].body+=" Le modèle le plus léger est aussi le plus large.";
  }
  if(rows[3].side && a.months!==null && b.months!==null){
    const gap=Math.abs(a.months-b.months);
    const duration=gap>=24 ? "environ "+Math.round(gap/12)+" ans" : gap+" mois";
    rows[3].body=change ? "Tu "+(b.months>a.months?"gagnes ":"perds ")+duration+" de suivi de sécurité estimé. C’est important si tu comptes garder ton téléphone longtemps."
      : "Le "+better(rows[3].side)+" devrait recevoir des correctifs de sécurité pendant "+duration+" de plus.";
  }
  if(!measured && ba && bb && ba!==bb) {
    rows[4].body=`Le ${a.name} embarque ${ba.toLocaleString("fr-FR")} mAh et le ${b.name} ${bb.toLocaleString("fr-FR")} mAh.`+
      (autonomy.side ? " Les essais sont plus favorables au "+better(autonomy.side)+", sans durée directement comparable." : " L’écran et la consommation changent la donne. Les essais disponibles ne permettent pas de chiffrer l’écart en heures.");
  }
  if(!measured && ba && ba===bb) rows[4].body="Les deux batteries affichent "+ba.toLocaleString("fr-FR")+" mAh. Sans mesures comparables, difficile de dire laquelle tiendra le plus longtemps à l’usage.";

  const [ra,rb]=specs("refresh_hz");
  const [ca,cb]=specs("chip_score");
  if(priority==="fluidite") rows.push({key:priority,title:"Fluidité",side:ahead(ca,cb,9),body:"Indice de puissance PickJust sur 100 pour "+pair(ca?.toString()??null,cb?.toString()??null)+" Un écart se remarque surtout avec des applications exigeantes, moins pour les messages.",benefit:"la puissance pour les applications exigeantes"});
  if(priority==="ecran") rows.push({key:priority,title:"Écran",side:null,body:"Fréquence maximale pour "+facts("refresh_hz",ra,rb)+" Elle joue sur le défilement, sans suffire à juger les couleurs ou la lisibilité au soleil.",benefit:"l’écran"});
  if(priority==="resistance") rows.push({key:priority,title:"Résistance",side:null,body:"Protection annoncée pour "+pair(str(a.specs.ip),str(b.specs.ip))+" Cet indice concerne l’eau et la poussière, pas les chutes.",benefit:"la résistance"});
  // Comparer les résultats d’un même banc d’essai, séparément par usage.
  const labA=a.evidence?.scores, labB=b.evidence?.scores;
  if (labA && labB) {
    for (const index of [0,1]) {
      const row=rows[index];
      const side=ahead(labA[index],labB[index],4);
      const conflict=side && row.side && side!==row.side;
      const pressSide=index===0?photo.side:video.side;
      row.side=side && pressSide && side!==pressSide ? null : side;
      row.benefit=index===0?"la qualité photo globale":"le rendu vidéo";
      const field=index===0?"photo":"vidéo";
      row.body=(side ? "Dans le test "+field+" de PhoneArena, le "+better(side)+" prend l’avantage." : "Les résultats "+field+" sont proches chez PhoneArena.")
        + (conflict && index===1 && pressSide ? " Les avis de presse vont dans l’autre sens, donc difficile de trancher." : "")
        ;
    }
  }
  for(const [index,aspect] of ["photo","video"].entries()){
    const examples=[a,b].flatMap(p=>{
      const note=p.evidence?.notes.find(n=>n.aspect===aspect);
      return note?[p.name+" — "+note.text+(note.text.includes(note.source)?"":" ("+note.source+")")]:[];
    });
    if(examples.length){
      if(index===1 && !(labA && labB)) rows[index].body=video.side?"Les avis de presse favorisent le "+better(video.side)+".":"";
      if(index===0 && !zoomSide && !photo.side && !(labA && labB)) rows[index].body="";
      rows[index].body=[rows[index].body,...examples].filter(Boolean).join("\n");
    }
  }
  if ([a.id,b.id].includes("apple-iphone-18-pro") && [a.id,b.id].includes("samsung-galaxy-s26-ultra")) {
    rows[1].body="Dans le même plan filmé en 4K HDR à 30 images par seconde, Tom’s Guide trouve le zoom de l’iPhone plus fluide. Le Galaxy hésite un instant avant de refaire le point, mais montre plus de détails en très gros plan.";
    rows.push({key:"transition",title:"Fluidité du zoom en vidéo",side:a.id==="apple-iphone-18-pro"?"a":"b",body:"Si tu passes d’un plan large à un sujet rapproché sans couper, ce changement de cadrage est plus doux sur l’iPhone dans cet essai.",benefit:"la fluidité du zoom pendant que tu filmes"});
  }
  for(const [index,aspect] of [[0,"photo"],[1,"video"],[4,"autonomie"]] as const){
    if(rows[index].side || (index!==4 && labA && labB) || (index===4 && measured)) continue;
    const single=[a,b].flatMap(p=>{
      const note=p.evidence?.individual.find(n=>n.aspect===aspect);
      return note && !p.evidence?.notes.some(n=>n.aspect===aspect)?[p.name+" — "+note.text]:[];
    });
    if(single.length) rows[index].body+="\n"+single.join("\n");
  }
  if(measured){
    const hours=(value:number)=>Math.round(value)+" h";
    rows[4].body="Dans le même test européen, le "+a.name+" tient "+hours(ha)+" et le "+b.name+" "+hours(hb)+". Ce test alterne activité et repos. L’autonomie réelle dépendra de l’utilisation.";
  }
  const streaming=!!(a.evidence?.endurance && b.evidence?.endurance);
  const baTest=streaming?a.evidence?.endurance:a.evidence?.playback, bbTest=streaming?b.evidence?.endurance:b.evidence?.playback;
  if(baTest && bbTest && baTest.source===bbTest.source){
    const time=(m:number)=>m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+String(m%60).padStart(2,"0"):"");
    for(const usage of ["video","web"] as const){
      const x=baTest[usage],y=bbTest[usage], gap=Math.abs(x-y);
      const side=ahead(x,y,Math.max(20,Math.max(x,y)*0.05));
      const label=usage==="web"?"navigation web":streaming?"vidéo en ligne":"vidéo hors ligne";
      rows.push({key:"battery_"+usage,title:"Autonomie en "+label,side,
        body:(side?"Le "+better(side)+" tient "+time(gap)+" de plus. ":"Les durées sont proches. ")+
          baTest.source+" mesure environ "+time(x)+" pour le "+a.name+" et "+time(y)+" pour le "+b.name+".",
        benefit:"l’autonomie en "+label});
    }
    if(!measured) rows[4].body="Ces durées correspondent à un usage continu. Une journée mêlant appels, déplacements et vidéo donnera un résultat différent.";
  }
  if(streaming && a.evidence?.playback && b.evidence?.playback){
    const x=a.evidence.playback.video,y=b.evidence.playback.video;
    const side=ahead(x,y,Math.max(20,Math.max(x,y)*0.05));
    rows.push({key:"offline",title:"Vidéo hors ligne",side,benefit:"les films téléchargés",body:"Pour un film téléchargé, Notebookcheck mesure environ "+Math.round(x/60)+" h sur le "+a.name+" et "+Math.round(y/60)+" h sur le "+b.name+"."});
  }
  const zoomLabel=(p:DuelPhone,z:number)=>{
    const text=String(p.specs.cameras);
    const marks=Array.from(text.matchAll(/(\d+(?:[.,]\d+)?)\s*[x×]/gi),m=>Number(m[1].replace(",","."))).filter(n=>n>1 && n<=z);
    return Array.from(new Set([...marks,z])).sort((x,y)=>x-y).map(n=>n.toLocaleString("fr-FR")+"×").join(" et ");
  };
  if(za && zb && zoomSide){
    const high=zoomSide==="a"?a:b, low=zoomSide==="a"?b:a;
    const max=Math.max(za,zb),min=Math.min(za,zb);
    const extra=min===1
      ? "Le "+low.name+" n’a pas de téléobjectif. Il utilise le zoom numérique. Il agrandit une partie de la photo, ce qui peut faire perdre des détails."
      : "Le "+low.name+" propose un zoom optique jusqu’à "+min.toLocaleString("fr-FR")+"×.";
    const label=zoomLabel(high,max);
    rows.push({key:"zoom",title:"Portée du zoom",side:zoomSide,benefit:"la portée du zoom",
      body:"Le "+high.name+" a "+(label.includes(" et ")?"des téléobjectifs ":"un téléobjectif ")+label+" (zoom optique). À ce niveau, tu rapproches le sujet sans la perte de qualité liée au zoom numérique. "+extra});
  } else if (za && za===zb && (za===1 || (hasLens(a)&&hasLens(b)))) {
    rows.push({key:"zoom",title:"Portée du zoom",side:null,benefit:"les photos de loin",body:za===1?"Les deux utilisent le zoom numérique pour voir plus loin. En agrandissant la photo, tu risques de perdre des détails.":"Les deux ont un téléobjectif (zoom optique) allant jusqu’à "+za.toLocaleString("fr-FR")+"×. À ce niveau, tu rapproches le sujet sans la perte de qualité liée au zoom numérique."});
  }
  if(priority==="zoom" && !rows.some(r=>r.key==="zoom")) rows.push({key:"zoom",title:"Portée du zoom",side:null,benefit:"les photos de loin",body:"Les données disponibles ne permettent pas de comparer les deux zooms optiques avec assez de précision."});
  const colorEvidence = [a,b].flatMap(p=>{
    const note=p.evidence?.colors[0];
    return note ? [p.name+" — "+note.text+" ("+note.source+")"] : [];
  });
  if(colorEvidence.length || priority==="colors"){
    const missing = colorEvidence.length===1 ? "Pour l’autre modèle, il manque un essai du même type." : "";
    rows.push({key:"colors",title:"Couleurs entre objectifs",side:null,benefit:"la fidélité des couleurs",body:colorEvidence.length?[...colorEvidence,missing].filter(Boolean).join("\n"):"On ne sait pas encore si le ciel ou les visages gardent la même teinte quand tu changes d’objectif sur ces deux modèles."});
  }
  if(labA && labB){
    for(const [key,title,benefit,index,threshold] of [
      ["filmZoom","Filmer de loin","les vidéos de loin",6,2],
      ["filmWide","Filmer un groupe","les vidéos en ultra grand-angle",5,2],
      ["filmMain","Vidéo au quotidien","la vidéo avec la caméra principale",4,4]
    ] as const){
      const side=ahead(labA[index],labB[index],threshold);
      const scene=index===6?"quand tu zoomes en filmant":index===5?"quand tu élargis le cadre pour filmer tout un groupe":"quand tu filmes avec l’objectif principal";
      rows.push({key,title,benefit,side,body:side?"Dans les essais de PhoneArena, le "+better(side)+" obtient de meilleurs résultats "+scene+".":"Les deux modèles obtiennent des résultats proches "+scene+" chez PhoneArena."});
    }
  }
  const lensNotes=[a,b].flatMap(p=>p.evidence?.observations[0]?[p.name+" — "+p.evidence.observations[0].text]:[]);
  const wideSide=labA && labB ? ahead(labA[2],labB[2],2) : null;
  if(wideSide) lensNotes.unshift("Pour les photos de groupe ou de paysage, PhoneArena donne l’avantage au "+better(wideSide)+".");
  if(labA && labB && Math.abs(labA[3]-labB[3])>=3){
    const side=ahead(labA[3],labB[3]);
    const zoom=rows.find(r=>r.key==="zoom");
    if(!zoom || zoom.side!==side) rows.push({key:"zoom_quality",title:"Qualité des photos zoomées",side,benefit:"la qualité des photos zoomées",body:"Dans les essais de PhoneArena, le "+better(side)+" obtient de meilleurs résultats pour les photos prises de loin."});
  }
  if(lensNotes.length) rows.push({key:"lenses",title:"Ultra grand-angle",side:wideSide,benefit:"les photos de groupe",body:"L’ultra grand-angle permet de faire entrer plus de monde dans la photo sans reculer.\n"+lensNotes.join("\n")});
  if(priority!=="fluidite" && ca && cb && Math.abs(ca-cb)>=10){
    const side=ahead(ca,cb);
    rows.push({key:"power",title:"Performances",side,benefit:"les applications exigeantes",body:"Le "+better(side)+" a plus de puissance pour les jeux et le montage vidéo. Pour les messages et le web, tu verras moins de différence."});
  }
  // Décrire les usages séparément, sans déduire la qualité d'image du prix ou de la marque.
  const strengths: Record<"a"|"b", {key:string; phrase:string}[]> = {a:[],b:[]};
  const add = (key:string,title:string,side:Side,benefit:string,phrase:string,body:string) => {
    if(!side) return;
    strengths[side].push({key,phrase});
    rows.push({key,title,side,benefit,body});
  };
  const display = (p:DuelPhone) => {
    const tech=str(p.specs.screen_tech)??"";
    return /oled/i.test(tech)?"OLED":/lcd|ips|pls/i.test(tech)?"LCD":null;
  };
  const da=display(a),db=display(b);
  if(da && db && da!==db){
    const side=da==="OLED"?"a":"b";
    add("contraste","Contraste de l’écran",side,"des noirs plus profonds","affiche des noirs plus profonds grâce à son écran OLED",
      "Sur le "+better(side)+", les pixels noirs s’éteignent complètement. Dans les scènes sombres, les noirs sont plus profonds que sur l’écran LCD de l’autre téléphone.");
  }
  if(ra && rb && Math.abs(ra-rb)>=30){
    const side=ahead(ra,rb);
    add("defilement","Fluidité de l’écran",side,"un défilement plus fluide","affiche un défilement plus fluide ("+Math.max(ra,rb)+" Hz contre "+Math.min(ra,rb)+" Hz)",
      "L’écran du "+better(side)+" monte à "+Math.max(ra,rb)+" Hz contre "+Math.min(ra,rb)+" Hz. Tu le remarques surtout en faisant défiler une page.");
  }
  if(priority==="ecran" && rows.some(r=>["contraste","defilement"].includes(r.key))) rows.splice(rows.findIndex(r=>r.key==="ecran"),1);
  if(fastA!==fastB && va && vb && (fastA?vb:va).match(/4K[^;]*?30\s*(i\/s|fps|ips|images)/i)){
    const side=fastA?"a":"b";
    if(!rows[1].side || rows[1].side===side) strengths[side].push({key:"video",phrase:"filme les mouvements de façon plus fluide en 4K"});
    const mode="En 4K, le "+better(side)+" filme à 60 images par seconde contre 30 pour le "+(fastA?b.name:a.name)+". La différence se voit surtout quand tu filmes du sport.";
    if(!rows[1].side && !(labA && labB)){
      rows[1].title="Fluidité en 4K";
      rows[1].side=side;
      rows[1].benefit="la fluidité en 4K";
      rows[1].body=mode+(rows[1].body.includes(" — ")? "\n"+rows[1].body.split("\n").filter(x=>x.includes(" — ")).join("\n"):"");
    }
  }
  const benchmarkA=a.evidence?.benchmarks,benchmarkB=b.evidence?.benchmarks;
  if(benchmarkA && benchmarkB){
    const side=ahead(benchmarkA.mainPhoto,benchmarkB.mainPhoto,4);
    rows[0]={key:"photo",title:"Photo avec l’objectif principal",side,benefit:"les photos avec l’objectif principal",
      body:side?"À 1×, le "+better(side)+" obtient le meilleur résultat chez PhoneArena. C’est l’objectif que tu utilises quand tu ouvres l’appareil photo.":"À 1×, les résultats sont proches chez PhoneArena."};
  }
  const [pa,pb]=benchmarkA && benchmarkB?[benchmarkA.multi,benchmarkB.multi]:[ca,cb];
  if(pa && pb && Math.abs(pa-pb)>=(benchmarkA && benchmarkB?Math.min(pa,pb)*.25:15)){
    const side=pa>pb?"a":"b";
    const chip=str((side==="a"?a:b).specs.chip)?.replace(/ \(.*$/,"");
    const phrase="est plus rapide pour les jeux et le montage vidéo"+(chip?" grâce à sa puce "+chip:"");
    const power=rows.find(r=>r.key==="power" || r.key==="fluidite");
    if(power){
      power.side=side;
      power.body="Le "+better(side)+" "+phrase+". Pour les messages ou le web, la différence est moins visible.";
      strengths[side].push({key:power.key,phrase});
    } else add("power","Performances",side,"les applications exigeantes",phrase,"Le "+better(side)+" "+phrase+".");
  }
  if(ra && ra===rb && ra>=90 && rows.some(r=>r.key==="power" && r.side)){
    const power=rows.find(r=>r.key==="power")!;
    power.body+=" Les deux écrans montent à "+ra+" Hz. Cette fréquence ne dit pas à quelle vitesse les applications se lancent.";
  }
  const wifi=(p:DuelPhone)=>Number(/^Wi[-‑ ]?Fi ([4567])(?:E)?$/i.exec(str(p.specs.wifi)??"")?.[1]);
  const fa=wifi(a),fb=wifi(b);
  if(fa && fb && fa!==fb){
    const side=fa>fb?"a":"b";
    add("wifi","Wi-Fi",side,"une connexion Wi-Fi plus récente","prend en charge le Wi-Fi "+Math.max(fa,fb),
      "Le "+better(side)+" accepte le Wi-Fi "+Math.max(fa,fb)+" contre le Wi-Fi "+Math.min(fa,fb)+". Pour en profiter, ta box doit aussi être compatible.");
  }
  const os=(p:DuelPhone)=>/^iOS/i.test(String(p.specs.os_initial))?"iOS":/^Android/i.test(String(p.specs.os_initial))?"Android":null;
  if(os(a) && os(b) && os(a)!==os(b)) rows.push({key:"os",title:"Système",side:null,benefit:"le système",body:a.name+" — "+os(a)+"\n"+b.name+" — "+os(b)+"\nSi tu changes de système, vérifie que tes applications et ta montre sont compatibles."});
  const hasWide=(p:DuelPhone)=>p.evidence?.benchmarks?.wide ?? /ultra[ -]?grand[ -]?angle/i.test(str(p.specs.cameras)??"");
  const singleLens=(p:DuelPhone)=>p.evidence?.benchmarks ? !p.evidence.benchmarks.wide : /^\d+ (Mpx|MP) principal$/i.test(str(p.specs.cameras)??"");
  if((hasWide(a) && singleLens(b)) || (hasWide(b) && singleLens(a))){
    const side=hasWide(a)?"a":"b";
    const note="Le "+better(side)+" a un ultra grand-angle. Tu peux faire entrer tout le groupe dans la photo sans reculer.";
    const lens=rows.find(r=>r.key==="lenses");
    if(lens){lens.body=note+"\n"+lens.body; lens.side=side;}
    else rows.push({key:"lenses",title:"Photos de groupe",side,benefit:"les photos de groupe",body:note});
    strengths[side].push({key:"lenses",phrase:"permet de cadrer plus large grâce à son ultra grand-angle"});
  }
  const focusKey = ({ format: "une_main", suivi: "longevite" } as Record<string, string>)[priority] ?? priority;
  const order=["photo","video","power","contraste","defilement","zoom","colors","lenses","zoom_quality","filmMain","filmZoom","filmWide","autonomie","battery_video","battery_web","offline","longevite","jeux","wifi","os","prix","une_main"];
  rows.sort((x,y)=>order.indexOf(x.key)-order.indexOf(y.key));
  const focus = focusKey==="ecran" ? rows.find(r=>["contraste","defilement","ecran"].includes(r.key)) : rows.find(row => row.key === focusKey);
  const visible = rows.filter(r=>r!==focus);
  const ordered = focus ? [focus, ...visible.sort((x,y)=>focusKey==="autonomie"?Number(y.key.startsWith("battery_"))-Number(x.key.startsWith("battery_")):0)] : rows;
  const relevant=ordered.filter(row=>row.key!=="une_main" || focusKey==="une_main");
  const primary = focus?.key==="video" && !focus.side ? rows.find(r=>r.key==="transition") ?? focus : focus ?? relevant.find(row => row.side);
  const gain = relevant.find(row => row.side === "b" && row.key !== "prix");
  const loss = relevant.find(row => row.side === "a" && row.key !== "prix");
  let advice: string;
  if (change) {
    if(focus?.key==="autonomie" && !focus.side && baTest && bbTest){
      const winner=rows.find(r=>r.key.startsWith("battery_") && r.side);
      advice=winner?"Pour "+winner.benefit+", le "+better(winner.side)+" tient plus longtemps. Regarde aussi l’autre usage avant de changer.":"Les durées sont proches. Si ta batterie te convient encore, garde ton téléphone.";
    } else if (focus?.key==="photo" && focus.side && focus.side===zoomSide) {
      advice=zoomSide==="a"?"Garde ton "+a.name+" si tu aimes prendre des photos de loin. "+(gain?"Le "+b.name+" est surtout intéressant pour "+gain.benefit+".":"Tu perdras de la portée en changeant."):"Le "+b.name+" est un bon choix si tu photographies souvent des sujets éloignés."+(loss?" En échange, tu perds sur "+loss.benefit+".":"");
    } else if (focus?.key==="photo" && !focus.side && zoomSide) {
      advice=zoomSide==="a"?"Garde ton "+a.name+" si tu photographies souvent de loin. Il garde l’avantage sur le zoom.":"Si tu photographies souvent de loin, le "+b.name+" te donnera plus de portée. Pour les autres photos, les tests ne tranchent pas.";
    } else if (focus?.key==="video" && !focus.side && primary?.key==="transition") {
      advice=primary.side==="a"?"Garde ton iPhone si tu zoomes souvent pendant la prise de vue. Le Galaxy devient intéressant pour les très gros plans.":"Le passage à l’iPhone est intéressant si tu zoomes en plein enregistrement. Garde ton Galaxy si tu filmes surtout de très loin.";
    } else if (focus?.key==="prix") {
      advice="Garder ton "+a.name+" évite un nouvel achat. "+(gain?"Le "+b.name+" se justifie surtout pour "+gain.benefit+".":"Aucun gain décisif ne ressort des données disponibles.");
    } else if (focus?.side === "a") {
      advice = `Garde ton ${a.name} si ta priorité reste ${focus.benefit}. `
        + (gain ? `Le ${b.name} peut t’intéresser si tu recherches surtout ${gain.benefit}.` : "");
    } else if (gain && (!focus || focus.side === "b")) {
      const reason = gain.key === "longevite"
        ? `Le ${b.name} devrait recevoir des mises à jour de sécurité plus longtemps que ton ${a.name}.`
        : `Le ${b.name} peut t’intéresser si tu recherches surtout ${gain.benefit}.`;
      const keep = loss?.key === "une_main" && widthSide === "a"
        ? `Ton ${a.name} est plus facile à tenir d’une main car il est moins large.`
        : loss ? `Ton ${a.name} garde un avantage pour ${loss.benefit}.`
          : `Si ton ${a.name} te convient déjà au quotidien, tu peux le garder.`;
      advice = reason + " " + keep;
    } else {
      advice = `Si ton ${a.name} répond encore à tes besoins, garde-le. `
        + (gain ? `Le ${b.name} vaut surtout le détour si tu cherches ${gain.benefit}.`
          : "Les écarts documentés donnent peu de raisons de changer.");
    }
  } else if (primary?.side) {
    const other = relevant.find(row => row.side && row.side !== primary.side);
    advice = `Choisis ${primary.side === "a" ? a.name : b.name} si tu privilégies ${primary.benefit}.`
      + (other ? ` Pour ${other.benefit}, ${other.side === "a" ? a.name : b.name} a l’avantage.` : "");
  } else {
    advice = focus ? `Les données disponibles départagent mal les deux modèles sur ce qui compte pour toi. Compare aussi leur autonomie et la durée des mises à jour.`
      : "Les données disponibles départagent mal les deux modèles. Regarde aussi leur autonomie et la durée des mises à jour.";
  }

  if(priority==="general" || priority==="video" && focus?.benefit==="la fluidité en 4K"){
    for(const side of ["a","b"] as const){
      const features=strengths[side];

      const byKey:Record<string,string> = {
        photo:"prend de meilleures photos dans les tests",
        longevite:"devrait recevoir des mises à jour de sécurité plus longtemps",
        autonomie:"tient plus longtemps selon les mesures européennes",
        zoom:"permet de photographier de plus loin grâce au zoom optique",
        video:"obtient de meilleurs résultats vidéo dans les tests",
        power:"a plus de puissance pour les applications exigeantes"
      };
      for(const row of ordered) if(row.side===side && byKey[row.key] && !features.some(f=>f.key===row.key)
        && (row.key!=="autonomie" || measured) && (row.key!=="photo" || photo.side===side || labA && labB))
          features.push({key:row.key,phrase:byKey[row.key]});
    }
    const rank=["video","power","contraste","photo","autonomie","defilement","lenses","longevite","zoom","wifi"];
    const describe=(side:"a"|"b",max:number)=>{
      const list=strengths[side].sort((x,y)=>rank.indexOf(x.key)-rank.indexOf(y.key)).slice(0,max);
      if(!list.length) return "";
      const subject=side==="a" && change?"Ton "+a.name:"Le "+better(side);
      return subject+" "+list.map(x=>x.phrase).join(". Il ")+".";
    };
    const first=focus?.side ?? (strengths.b.length>strengths.a.length || (strengths.b.length===strengths.a.length && change)?"b":"a");
    const second=first==="a"?"b":"a";
    if(strengths[first].length>=1 && (strengths[first].length>=2 || strengths[second].length || focus?.side)){
      advice=[describe(first,2),describe(second,2)].filter(Boolean).join(" ");
    }
  }
  if(priority==="general" && different){
    const high=posA.tier!>posB.tier!?"a":"b";
    const low=high==="a"?"b":"a";
    const upper=better(high),lower=better(low);
    const wins=(key:string,side:Side)=>rows.some(r=>r.key===key && r.side===side);
    const subjects:string[]=[];
    const reach=high==="a"?za:zb;
    if(wins("photo",high)) subjects.push(benchmarkA && benchmarkB?"la photo avec l’objectif principal":"la photo");
    if(wins("video",high)) subjects.push(rows.find(r=>r.key==="video")?.title==="Fluidité en 4K"?"la fluidité des vidéos en 4K":"la vidéo");
    if(wins("zoom",high) && reach) subjects.push("le zoom optique "+reach.toLocaleString("fr-FR")+"×");
    const intro=transition(posA,posB,change);
    if(subjects.length && wins("power",high)){
      const benefits=subjects.length===1?subjects[0]:subjects.slice(0,-1).join(", ")+" et "+subjects.at(-1);
      const chip=str((high==="a"?a:b).specs.chip)?.replace(/ \(.*$/,"");
      const processor=chip?"Avec sa puce "+chip+", il":"Il";
      const speed=processor+" est aussi plus rapide pour les jeux et le montage vidéo.";
      const keep:string[]=[];
      if(wins("defilement",low)) keep.push("un écran "+(low==="a"?ra:rb)+" Hz");
      if(wins("lenses",low) && strengths[low].some(f=>f.key==="lenses")) keep.push("un ultra grand-angle pour les photos de groupe");
      if(!keep.length && wins("autonomie",low) && measured) keep.push("une meilleure autonomie selon les mesures européennes");
      const subject=(change && low==="a"?"Ton ":"Le ")+lower;
      const tail=keep.length?subject+" garde "+keep.join(" et ")+"."
        :ra && ra===rb && ra>=90?"Les deux écrans montent à "+ra+" Hz. Pour faire défiler tes messages, le changement sera moins visible.":"";
      advice=[intro,(change && high==="a"?"Ton ":"Le ")+upper+" prend l’avantage pour "+benefits+".",speed,tail].filter(Boolean).join(" ");
    } else if(change && intro) advice=intro+" "+advice;
  }
  function labelFor(key:string,side:Side){
    const win=!!side;
    if(key==="mainPhoto" && mainA && mainB) return advantage(win,Math.abs(mainA-mainB),4,10,20);
    if(key==="photo" && benchmarkA && benchmarkB) return advantage(win,Math.abs(benchmarkA.mainPhoto-benchmarkB.mainPhoto),4,10,20);
    if((key==="photo" || key==="video") && labA && labB){
      const i=key==="photo"?0:1;
      return advantage(win,Math.abs(labA[i]-labB[i]),4,10,25);
    }
    if(key==="zoom" && za && zb) return advantage(win,Math.abs(za-zb),0,2,4);
    if((key==="power" || key==="fluidite") && pa && pb)
      return benchmarkA && benchmarkB?advantage(win,Math.max(pa,pb)/Math.min(pa,pb),1.1,1.5,2):advantage(win,Math.abs(pa-pb),5,15,30);
    if(key==="defilement" && ra && rb) return advantage(win,Math.abs(ra-rb),0,60);
    return advantage(win);
  }
  if(focusKey==="colors") advice=colorEvidence.length===2?"Si tu changes souvent de cadrage, regarde surtout si les visages gardent la même teinte. Ces essais séparés ne suffisent pas à classer les deux téléphones.":"Les essais sont trop incomplets pour choisir sur les couleurs seules." ;
  // Les vues thématiques restent indépendantes de la sélection des lignes du résumé.
  const groups:Record<string,string[]>={
    photo:["photo","zoom","zoom_quality","lenses","colors"],
    video:["video","transition","filmMain","filmWide","filmZoom"],
    autonomie:["autonomie","battery_web","battery_video","offline"],
    zoom:["zoom","zoom_quality"], ecran:["ecran","contraste","defilement"],
    fluidite:["fluidite","defilement"], jeux:["jeux","power"]
  };
  const keys=groups[focusKey]??[focusKey];
  const topic=ordered.filter(r=>keys.includes(r.key));
  if(focusKey==="photo" && !colorEvidence.length)topic.push({
    key:"colors",title:"Couleurs entre objectifs",side:null,benefit:"les couleurs",
    body:"Aucun essai retenu ne permet de dire si les couleurs restent aussi fidèles sur les deux téléphones quand tu changes d’objectif."
  });
  const mainA=a.evidence?.mainPhoto,mainB=b.evidence?.mainPhoto;
  const closePhoto=labA && labB && Math.abs(labA[0]-labB[0])<=4;
  if(closePhoto && (wideSide || zoomSide)){
    const row=rows.find(r=>r.key==="photo")!;
    row.title="Photo";
    const main=mainA && mainB && mainA===mainB
      ?"À 1×, les deux appareils obtiennent la même note chez PhoneArena."
      :"Les notes photo globales sont proches chez PhoneArena, mais elles regroupent plusieurs objectifs.";
    row.body=[main,zoomSide?"Pour photographier de loin, le "+better(zoomSide)+" offre une plus grande portée optique.":"",
      wideSide?"Le "+better(wideSide)+" fait mieux en ultra grand-angle dans ce test.":""].filter(Boolean).join(" ");
    if(focusKey==="photo" && mainA && mainB){
      row.key="mainPhoto";
      row.benefit="les photos à 1×";
      row.title="Objectif principal · 1×";
      row.body=mainA===mainB?"À 1×, les deux appareils obtiennent la même note chez PhoneArena ("+mainA+" points). Les différences apparaissent quand tu changes de cadrage.":"PhoneArena donne "+mainA+" points au "+a.name+" et "+mainB+" au "+b.name+". C’est la caméra utilisée par défaut.";
      row.side=ahead(mainA,mainB,4);
    }
  }
  if(focusKey==="photo" && mainA && mainB && !topic.some(r=>r.title.includes("1×") || r.title.includes("objectif principal"))){
    const side=ahead(mainA,mainB,4);
    topic.splice(1,0,{key:"mainPhoto",title:"Objectif principal · 1×",side,benefit:"les photos à 1×",
      body:(side?"À 1×, le "+better(side)+" obtient le meilleur résultat chez PhoneArena.":"À 1×, les résultats sont proches chez PhoneArena.")+" "+pair(mainA+" points",mainB+" points")});
  }
  if((focusKey==="photo" || focusKey==="lenses") && !topic.some(r=>r.key==="lenses") && labA && labB)
    topic.push({key:"lenses",title:"Ultra grand-angle",side:null,benefit:"les photos de groupe",body:"Les résultats sont proches sur cet objectif dans les tests de PhoneArena."});
  if(focusKey==="lenses" && !topic.length) topic.push({key:"lenses",title:"Ultra grand-angle",side:null,benefit:"les photos de groupe",body:"Il manque des essais comparables pour cet objectif."});
  if(focusKey==="video" && va && vb && focus?.title==="Vidéo" && (labA && labB || focus.body.includes(" — "))){
    focus.body+="\n"+a.name+" — "+va+"\n"+b.name+" — "+vb;
  }
  if(focusKey!=="general" && focusKey!=="colors" && focusKey!=="autonomie"){
    const lead=topic.find(r=>r.side);
    if(focusKey==="photo" && zoomSide && wideSide===zoomSide){
      advice="Choisis le "+better(zoomSide)+" si tu photographies souvent des sujets éloignés ou des groupes. Son zoom optique te rapproche du sujet et son ultra grand-angle donne de meilleurs résultats dans ce test.";
    } else if(lead?.side){
      advice="Pour "+lead.benefit+", le "+better(lead.side)+" a l’avantage.";
      const tradeoff=topic.find(r=>r.side && r.side!==lead.side);
      if(tradeoff)advice+=" Pour "+tradeoff.benefit+", le "+better(tradeoff.side)+" fait mieux.";
    } else advice="Sur ce point, les données disponibles ne donnent pas d’avantage clair à l’un des deux téléphones.";
  }
  if(focusKey==="autonomie"){
    const web=topic.find(r=>r.key==="battery_web"),film=topic.find(r=>r.key==="battery_video");
    if(web?.side && film?.side && web.side!==film.side)
      advice="Le "+better(web.side)+" tient plus longtemps sur le Web. Pour regarder des vidéos, le "+better(film.side)+" tient plus longtemps.";
    else if(!focus?.side && !web?.side && !film?.side)advice="La capacité en mAh ne suffit pas pour départager ces téléphones en autonomie.";
    else advice="Pour "+(web?.side?web:film?.side?film:focus)!.benefit+", le "+better((web?.side?web:film?.side?film:focus)!.side)+" a l’avantage.";
  }
  return {
    filtered: focusKey!=="general" && topic.length>0,
    rows: (focusKey!=="general" && topic.length?topic:ordered.filter(row=>row===focus || row.key==="colors" || row.key==="lenses" || (row.key==="zoom" && za!==1) || row.side || row.key.startsWith("battery_") || row.body.includes(" — ") || (row.key==="autonomie" && baTest && bbTest) || (labA && labB && ["photo","video"].includes(row.key)) || (row.key==="video" && (va || vb)) || (row.key==="autonomie" && (ba || bb || measured)) || (row.key==="photo" && photo.side) || (row.key==="une_main" && wa && wb))).map(({ title, side, body, key }) => ({ label: (key==="mainPhoto" && mainA===mainB && (wideSide || zoomSide)) || key==="photo" && closePhoto && (wideSide || zoomSide) && !side ? "" : labelFor(key,side), title, win: side === "a" ? a.name : side === "b" ? b.name : "", body: elide(body) })),
    advice: elide(advice.trim()),
  };
}

