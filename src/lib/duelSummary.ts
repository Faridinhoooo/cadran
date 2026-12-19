import { positioning, transition, advantage, lineage, rangeGap, era, eraNote } from "./duelContext";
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

const joinList=(items:readonly string[])=>items.length<2?items[0]??"":items.slice(0,-1).join(", ")+" et "+items.at(-1);
const mainMpx=(p:DuelPhone)=>{const m=/(\d+)\s*Mpx/i.exec(str(p.specs.cameras)??""); return m?Number(m[1]):null;};
const chipName=(p:DuelPhone)=>str(p.specs.chip)?.replace(/ \(.*$/,"")??null;
// Ce que la génération suivante change d’après les fiches. Une valeur absente ne compte jamais comme un recul.
function progress(n:DuelPhone,o:DuelPhone){
  const photo:string[]=[], video:string[]=[], down:string[]=[];
  const [cn,co]=[num(n.specs.chip_score),num(o.specs.chip_score)];
  const chips=chipName(n) && chipName(o) && chipName(n)!==chipName(o) ? " ("+chipName(n)+" au lieu de "+chipName(o)+")" : "";
  if(cn!==null && co!==null && cn-co>=3){
    photo.push("une puce plus puissante"+chips+", qui aide à traiter les photos de nuit");
    video.push("une puce plus puissante"+chips+" pour traiter la vidéo");
  }
  let regression=false;
  if(cn!==null && co!==null && co-cn>=5){ down.push("une puce moins puissante"+chips); regression=true; }
  const [rn,ro]=[num(n.specs.ram_gb),num(o.specs.ram_gb)];
  if(rn!==null && ro!==null && rn<ro){ down.push("moins de mémoire vive ("+rn+" Go au lieu de "+ro+")"); regression=true; }
  const [mn,mo]=[mainMpx(n),mainMpx(o)];
  if(mn && mo && mn>mo) photo.push("un capteur principal de "+mn+" Mpx au lieu de "+mo);
  const [zn,zo]=[num(n.specs.optical_zoom),num(o.specs.optical_zoom)];
  if(zn && zo && zn>1 && zo<=1) photo.push("un téléobjectif");
  if(n.specs.ois===true && o.specs.ois===false){ photo.push("une stabilisation optique"); video.push("une stabilisation optique"); }
  const [vn,vo]=[str(n.specs.video),str(o.specs.video)];
  if(vn && vo){
    if(/8K/i.test(vn) && !/8K/i.test(vo)) video.push("la vidéo 8K");
    else if(video4k60(n.specs) && !video4k60(o.specs)) video.push("la 4K à 60 images par seconde");
    else if(/60\s*(i\/s|ips|fps)/i.test(vn) && !/60\s*(i\/s|ips|fps)/i.test(vo)) video.push("le 1080p à 60 images par seconde");
  }
  return {photo,video,down,regression};
}

export function summary(a: DuelPhone, b: DuelPhone, priority: string, change: boolean) {
  // Jamais de « non renseigné » : on n’affiche que les valeurs connues.
  const pair = (left: string | null, right: string | null) =>
    left === null && right === null ? "" : left === null ? `${b.name} (${right}).` : right === null ? `${a.name} (${left}).`
      : `${a.name} (${left}) et ${b.name} (${right}).`;
  const specs = (key: string) => [num(a.specs[key]), num(b.specs[key])] as const;
  const facts = (key: string, left: number | null, right: number | null) =>
    pair(left === null ? null : specText(key, left), right === null ? null : specText(key, right));
  const posA=positioning(a.id,a.release),posB=positioning(b.id,b.release);
  const different=posA.tier!==undefined && posB.tier!==undefined && posA.tier!==posB.tier;
  const press = (aspect: Aspect) => {
    const [left, right] = [a.reviews[aspect], b.reviews[aspect]];
    const describe = (review: typeof left) => review && `${verdictLabel(review.verdict).toLowerCase()} d’après ${review.count} tests`;
    // Deux ans d’écart ou plus : les avis ont été donnés face à des concurrents différents, on ne les oppose pas.
    const apart = posA.year!==null && posB.year!==null && Math.abs(posA.year-posB.year)>=2;
    const side = !different && !apart && left && right && left.verdict !== "partage" && right.verdict !== "partage"
      ? ahead(reviewSign(left.verdict), reviewSign(right.verdict)) : null;
    return { side, body: `Avis des tests pour ${pair(describe(left) ?? null, describe(right) ?? null)}` };
  };
  const [za, zb] = specs("optical_zoom");
  const hasLens=(p:DuelPhone)=>["samsung-galaxy-s25-ultra","samsung-galaxy-s23-plus","samsung-galaxy-s23"].includes(p.id) || /téléobjectif|périscop/i.test(String(p.specs.cameras));
  // Téléobjectifs annoncés (3×, 5×…). Un 5× n’est pas « meilleur » qu’un 3× : seul le choix de cadrage compte.
  const teleMarks=(p:DuelPhone,z:number|null)=>z && z>1 ? Array.from(new Set([...Array.from(String(p.specs.cameras).matchAll(/(\d+(?:[.,]\d+)?)\s*[x×]/gi),m=>Number(m[1].replace(",","."))).filter(n=>n>1 && n<=z),z])).sort((x,y)=>x-y) : [];
  const [ta,tb]=[teleMarks(a,za),teleMarks(b,zb)];
  const zoomSide:Side = (za && za>1 && !hasLens(a)) || (zb && zb>1 && !hasLens(b)) || !za || !zb ? null
    : (za>1)!==(zb>1) ? (za>1?"a":"b") : ahead(ta.length,tb.length);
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
      body: (wa && wb ? `Poids pour ${facts("weight_g", wa, wb)}` : "") + (xa && xb ? ` Largeur pour ${facts("width_mm", xa, xb)}` : "")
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
      body: ga !== null && gb !== null && Math.abs(ga-gb) > 4
        ? `Le ${ga > gb ? a.name : b.name} a plus de marge dans les jeux 3D : graphismes plus poussés et parties plus fluides.`
        : "En jeu, les deux se valent.",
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
  rows[1].body = ((both60
    ? "Les deux filment en 4K à 60 images par seconde. Le débit, le traitement de l’image et la stabilisation peuvent changer le rendu, surtout en mouvement ou le soir."
    : va && vb && fastA !== fastB ? `Le ${fastA?a.name:b.name} propose la 4K à 60 images par seconde ou plus. Ce mode est utile pour filmer du sport ou ralentir un mouvement. Il ne garantit pas une meilleure image.`
    : va && vb ? (va===vb ? "Les deux annoncent le même mode vidéo ("+va+"). La stabilisation et le traitement de l’image peuvent pourtant varier." : `Modes annoncés pour ${pair(va,vb)}`)
    : "")
    + (video.side ? " Les tests vidéo sont globalement plus favorables au "+better(video.side)+"."
      : " Les tests disponibles ne permettent pas de départager la qualité d’image.")).trim();
  if (weightSide && wa && wb) {
    rows[2].body = change ? `Tu passes de ${wa} à ${wb} g. C’est ${Math.abs(wa-wb)} g de ${wb<wa?"moins":"plus"} en main, un écart qui compte quand tu lis longtemps.`
      : `Le ${better(weightSide)} pèse ${Math.abs(wa-wb)} g de moins. Tu le remarqueras surtout si tu lis longtemps à une main.`;
    if(widthSide && widthSide!==weightSide) rows[2].body+=" Le modèle le plus léger est aussi le plus large.";
  }
  if(rows[3].side && a.months!==null && b.months!==null){
    const gap=Math.abs(a.months-b.months);
    const duration=gap>=24 ? "environ "+Math.round(gap/12)+" ans" : gap+" mois";
    rows[3].body=change ? "En passant au "+b.name+", tu "+(b.months>a.months?"gagnes ":"perds ")+"environ "+duration.replace(/^environ /,"")+" de mises à jour de sécurité. Ça compte si tu gardes ton téléphone plusieurs années."
      : "Le "+better(rows[3].side)+" devrait recevoir des correctifs de sécurité pendant "+duration+" de plus.";
  }
  if(!measured && ba && bb && ba!==bb) {
    rows[4].body=`Le ${a.name} embarque ${ba.toLocaleString("fr-FR")} mAh et le ${b.name} ${bb.toLocaleString("fr-FR")} mAh.`+
      (autonomy.side ? " Les essais sont plus favorables au "+better(autonomy.side)+", sans durée directement comparable." : " L’écran et la consommation changent la donne. Les essais disponibles ne permettent pas de chiffrer l’écart en heures.");
  }
  if(!measured && ba && ba===bb) rows[4].body="Les deux batteries affichent "+ba.toLocaleString("fr-FR")+" mAh. Sans mesures comparables, difficile de dire laquelle tiendra le plus longtemps à l’usage.";

  const [ra,rb]=specs("refresh_hz");
  const [ca,cb]=specs("chip_score");
  if(priority==="fluidite") rows.push({key:priority,title:"Fluidité",side:ahead(ca,cb,9),body:ca && cb && Math.abs(ca-cb)>9 ? "Le "+(ca>cb?a.name:b.name)+" est plus rapide avec les applications exigeantes. Pour les messages et le web, la différence se voit peu." : "Au quotidien, les deux sont aussi fluides l’un que l’autre.",benefit:"la puissance pour les applications exigeantes"});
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
  // L’étiquette énergie européenne reste une information secondaire : l’autonomie réelle passe d’abord.
  const euInfo=measured ? "Pour info, l’étiquette énergie européenne annonce "+Math.round(ha)+" h pour le "+a.name+" et "+Math.round(hb)+" h pour le "+b.name+"." : "";
  const capacity=ba && bb ? (ba===bb ? "Les deux batteries font "+ba.toLocaleString("fr-FR")+" mAh." : "Batterie de "+ba.toLocaleString("fr-FR")+" mAh pour le "+a.name+", "+bb.toLocaleString("fr-FR")+" mAh pour le "+b.name+".") : "";
  if(measured){
    rows[4].body=[capacity,"Aucune mesure en usage réel pour l’instant.",euInfo].filter(Boolean).join(" ");
  }
  const streaming=!!(a.evidence?.endurance && b.evidence?.endurance);
  const baTest=streaming?a.evidence?.endurance:a.evidence?.playback, bbTest=streaming?b.evidence?.endurance:b.evidence?.playback;
  // Phrases courtes reprises dans la ligne « Autonomie » de la vue d’ensemble.
  const batteryLines:{side:Side;text:string}[]=[];
  const time=(m:number)=>m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+String(m%60).padStart(2,"0"):"");
  if(baTest && bbTest && baTest.source===bbTest.source){
    for(const usage of ["video","web"] as const){
      const x=baTest[usage],y=bbTest[usage], gap=Math.abs(x-y);
      const side=ahead(x,y,Math.max(20,Math.max(x,y)*0.05));
      const title=usage==="web"?"Navigation sur Internet":streaming?"Vidéos en streaming":"Vidéos téléchargées";
      const scene=usage==="web"?"En naviguant sur Internet sans interruption":streaming?"En regardant des vidéos en streaming sans interruption":"En regardant des vidéos téléchargées sans interruption";
      const [first,second]=side==="b"?[y,x]:[x,y];
      const sentence=scene+", "+(side?"le "+better(side)+" tient "+time(gap)+" de plus":"les durées sont proches")+
        " ("+time(first)+" contre "+time(second)+", mesures "+baTest.source+").";
      batteryLines.push({side,text:sentence});
      rows.push({key:"battery_"+usage,title,side,body:sentence,
        benefit:usage==="web"?"l’autonomie sur Internet":"l’autonomie en vidéo"});
    }
    if(!measured) rows[4].body="";
  }
  if(streaming && a.evidence?.playback && b.evidence?.playback){
    const x=a.evidence.playback.video,y=b.evidence.playback.video;
    const side=ahead(x,y,Math.max(20,Math.max(x,y)*0.05));
    const body="Pour un film téléchargé, Notebookcheck mesure environ "+Math.round(x/60)+" h sur le "+a.name+" et "+Math.round(y/60)+" h sur le "+b.name+".";
    rows.push({key:"offline",title:"Films téléchargés",side,benefit:"les films téléchargés",body});
  }
  const batteryTheme=["autonomie","battery_video","battery_web"].includes(priority);
  if(batteryLines.length && !batteryTheme){
    // Vue d’ensemble : une seule ligne « Autonomie » qui regroupe toutes les mesures.
    const row=rows[4];
    row.body=[...batteryLines.map(l=>l.text),[capacity,euInfo].filter(Boolean).join(" ")].filter(Boolean).join("\n");
    // Le verdict vient des mesures réelles ; l’étiquette UE ne départage plus.
    const sides=new Set(batteryLines.map(l=>l.side).filter(Boolean));
    row.side=sides.size===1 ? [...sides][0] as Side : null;
    for(let i=rows.length-1;i>=0;i--) if(rows[i].key.startsWith("battery_") || rows[i].key==="offline") rows.splice(i,1);
  } else if(batteryLines.length){
    // Vue « Autonomie » : les mesures réelles ont leurs lignes, celle-ci garde la capacité et l’étiquette UE.
    rows[4]={...rows[4],title:"Batterie et étiquette UE",side:null,body:[capacity,euInfo].filter(Boolean).join(" ")};
  }
  const lensText=(marks:number[])=>marks.map(n=>n.toLocaleString("fr-FR")+"×").join(" et ");
  if(za && zb && zoomSide){
    const high=zoomSide==="a"?a:b, low=zoomSide==="a"?b:a;
    const [mh,ml]=zoomSide==="a"?[ta,tb]:[tb,ta];
    const body=!ml.length
      ? "Le "+high.name+" a "+(mh.length>1?"des téléobjectifs ":"un téléobjectif ")+lensText(mh)+" (zoom optique) : tu rapproches le sujet sans perdre en qualité. Le "+low.name+" n’a pas de téléobjectif. Il agrandit une partie de la photo (zoom numérique), ce qui fait perdre des détails."
      : "Le "+high.name+" a "+mh.length+" téléobjectifs ("+lensText(mh)+") : tu choisis le cadrage selon le sujet. Le "+low.name+" n’en a qu’un, à "+lensText(ml)+".";
    rows.push({key:"zoom",title:"Portée du zoom",side:zoomSide,benefit:ml.length?"le choix de cadrage en zoom":"les photos de loin",body});
  } else if (za && zb && za>1 && zb>1 && hasLens(a) && hasLens(b) && za!==zb) {
    const [far,near]=za>zb?[a,b]:[b,a];
    rows.push({key:"zoom",title:"Portée du zoom",side:null,benefit:"les photos de loin",
      body:"Le "+far.name+" a un téléobjectif "+lensText(far===a?ta:tb)+", le "+near.name+" un "+lensText(near===a?ta:tb)+". Un zoom plus fort rapproche davantage les sujets lointains, mais il cadre parfois trop serré. Un 3× tombe souvent plus juste pour les portraits et les scènes de rue. Plus fort ne veut pas dire meilleur : tout dépend de ce que tu photographies."});
  } else if (za && za===zb && (za===1 || (hasLens(a)&&hasLens(b)))) {
    rows.push({key:"zoom",title:"Portée du zoom",side:null,benefit:"les photos de loin",body:za===1?"Les deux utilisent le zoom numérique pour voir plus loin. En agrandissant la photo, tu risques de perdre des détails.":"Les deux ont un téléobjectif "+za.toLocaleString("fr-FR")+"× (zoom optique) : tu rapproches le sujet sans perdre en qualité."});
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
    rows.push({key:"power",title:"Performances",side,benefit:"les applications exigeantes",body:"Le "+better(side)+" a plus de puissance pour les jeux et le montage vidéo."});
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
      "Dans les scènes sombres, l’écran OLED affiche des noirs plus profonds que l’écran LCD.");
  }
  if(ra && rb && Math.abs(ra-rb)>=30){
    const side=ahead(ra,rb);
    add("defilement","Fluidité de l’écran",side,"un défilement plus fluide","affiche un défilement plus fluide ("+Math.max(ra,rb)+" Hz contre "+Math.min(ra,rb)+" Hz)",
      "Avec une fréquence maximale de "+Math.max(ra,rb)+" Hz contre "+Math.min(ra,rb)+" Hz, le défilement peut être plus fluide.");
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
      power.body=chip?"Sa puce "+chip+" fait surtout la différence dans les jeux et le montage vidéo.": "Le "+better(side)+" "+phrase+".";
      strengths[side].push({key:power.key,phrase});
    } else add("power","Performances",side,"les applications exigeantes",phrase,"Le "+better(side)+" "+phrase+".");
  }
  // Fluidité au quotidien (navigation, réseaux sociaux, applications) : déduite de l’écart de puissance, à système égal.
  {
    const power=rows.find(r=>r.key==="power" || r.key==="fluidite");
    const sys=(p:DuelPhone)=>p.id.startsWith("apple-")?"ios":"android";
    const sameOs=sys(a)===sys(b);
    const ratio=pa && pb?Math.max(pa,pb)/Math.min(pa,pb):null;
    const big=ratio!==null && (benchmarkA && benchmarkB ? ratio>=1.6 : Math.abs(pa!-pb!)>=25);
    const strong=Math.min(ca??0,cb??0)>=50 || Math.min(ra??0,rb??0)>=90;
    const hz=ra && ra===rb && ra>=90?" Les deux écrans montent à "+ra+" Hz.":"";
    let daily="";
    if(power?.side && big && sameOs) daily=" Au quotidien aussi, le "+better(power.side)+" est plus fluide : les applications s’ouvrent plus vite, et la navigation comme le passage d’une application à l’autre sont plus réactifs.";
    else if(!sameOs && power?.side) daily=" Pour la navigation et les réseaux sociaux, la fluidité ressentie dépend aussi du système (iOS ou Android) : les deux restent agréables au quotidien.";
    else if(power) daily=strong
      ? " En navigation, sur les réseaux sociaux et dans les applications du quotidien, les deux restent très fluides : pas de grande différence."+hz
      : " En navigation et sur les réseaux sociaux, les deux se valent : pas de grande différence au quotidien.";
    if(power && daily) power.body+=daily;
  }
  // Ce qui change vraiment au quotidien : charge, lisibilité au soleil, caméra frontale, photo de nuit.
  const [qa,qb]=specs("charge_w");
  if(qa && qb && Math.abs(qa-qb)>=10 && Math.max(qa,qb)/Math.min(qa,qb)>=1.3){
    const side:Side=qa>qb?"a":"b";
    const fast=Math.max(qa,qb), slow=Math.min(qa,qb);
    const measuredCharge=str((side==="a"?a:b).specs.charge_measured);
    add("charge","Vitesse de charge",side,"une recharge plus rapide","se recharge plus vite ("+fast+" W contre "+slow+" W)",
      "Le "+better(side)+" accepte jusqu’à "+fast+" W contre "+slow+" W"+(fast>=65?" : en général, une charge complète prend moins d’une heure.":" : la recharge est nettement plus rapide.")+" Il faut un chargeur compatible."
      +(measuredCharge?" En pratique, "+measuredCharge.replace(/^env\./,"environ").replace(" · "," selon ")+".":""));
  }
  const [na,nb]=specs("peak_nits");
  if(na && nb && Math.abs(na-nb)>=300 && Math.max(na,nb)/Math.min(na,nb)>=1.2){
    const side:Side=na>nb?"a":"b";
    const high=Math.max(na,nb), low=Math.min(na,nb);
    add("soleil","Lisibilité en plein soleil",side,"un écran plus lisible au soleil","reste plus lisible en plein soleil ("+high.toLocaleString("fr-FR")+" nits contre "+low.toLocaleString("fr-FR")+")",
      "L’écran du "+better(side)+" monte jusqu’à "+high.toLocaleString("fr-FR")+" nits contre "+low.toLocaleString("fr-FR")+(high>=2500?". Il reste lisible même en plein soleil.":". Dehors, il reste plus facile à lire."));
  }
  const selfie4k=(p:DuelPhone)=>{const v=str(p.specs.front_video); return v===null?null:/4K/i.test(v);};
  const [fa4,fb4]=[selfie4k(a),selfie4k(b)];
  if(fa4!==null && fb4!==null && fa4!==fb4){
    const side:Side=fa4?"a":"b";
    add("frontale","Caméra frontale",side,"une caméra frontale plus complète","filme en 4K avec sa caméra frontale",
      "La caméra frontale du "+better(side)+" filme en 4K, celle du "+better(side==="a"?"b":"a")+" se limite au 1080p. Ça compte pour les appels vidéo, les stories et les vlogs.");
  }
  // Petits écarts de capteurs entre modèles proches (ex. version FE ou « plus ») : téléobjectif, ultra grand-angle, selfie.
  const sensor=(p:DuelPhone,k:"tele"|"wide"|"selfie")=>{
    const t=k==="selfie"?str(p.specs.front_camera):str(p.specs.cameras);
    const m=t===null?null:k==="selfie"?/(\d+)\s*Mpx/i.exec(t):new RegExp("(\\d+)\\s*Mpx\\s*"+(k==="tele"?"(?:t[ée]l[ée]objectif|p[ée]riscope)":"ultra"),"i").exec(t);
    return m?Number(m[1]):null;
  };
  const sensorNames={tele:"téléobjectif",wide:"ultra grand-angle",selfie:"caméra selfie"} as const;
  const sensorGaps=(["tele","wide","selfie"] as const).map(k=>({k,x:sensor(a,k),y:sensor(b,k)}))
    .filter((g):g is {k:"tele"|"wide"|"selfie";x:number;y:number}=>g.x!==null && g.y!==null && Math.abs(g.x-g.y)>=2);
  for(const side of ["a","b"] as const){
    const mine=sensorGaps.filter(g=>side==="a"?g.x>g.y:g.y>g.x);
    if(!mine.length) continue;
    const parts=mine.map(g=>sensorNames[g.k]+" ("+Math.max(g.x,g.y)+" Mpx contre "+Math.min(g.x,g.y)+")");
    const names=joinList(mine.map(g=>(g.k==="selfie"?"une ":"un ")+sensorNames[g.k]));
    add("capteurs","Capteurs photo",side,"des capteurs un peu plus définis",
      "a "+names+" un peu plus défini"+(mine.length>1?"s":""),
      "Le "+better(side)+" a "+(mine.length>1?"des capteurs":"un capteur")+" un peu plus défini"+(mine.length>1?"s":"")+" : "+joinList(parts)+". Plus de mégapixels ne fait pas tout, mais sur deux modèles proches, c’est souvent un peu plus de détails.");
  }
  // Les Pixel sont réputés en photo de nuit, y compris les anciens (Pixel 7, 8), face aux modèles de leur gamme.
  const pixel=(p:DuelPhone)=>/^google-pixel-\d+/.test(p.id) && !/fold/.test(p.id) && Number(/^google-pixel-(\d+)/.exec(p.id)![1])>=6;
  if(pixel(a)!==pixel(b) && rows.find(r=>r.key==="photo")?.side!==(pixel(a)?"b":"a")){
    const side:Side=pixel(a)?"a":"b";
    const P=side==="a"?posA:posB, O=side==="a"?posB:posA;
    if(P.rank!==undefined && O.rank!==undefined && P.rank>=O.rank-0.5)
      add("nuit","Photos de nuit",side,"les photos de nuit","est réputé pour ses photos de nuit",
        "Les Pixel sont réputés pour leurs photos de nuit, souvent au-dessus des concurrents de leur gamme. C’est vrai aussi des anciens modèles comme les Pixel 7 et 8.");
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
  // Sans test commun : l’équipement publié (téléobjectif, ultra grand-angle, stabilisation, 4K à 60, puce) peut départager
  // la photo et la vidéo ; la gamme seule ne le peut pas (étape 2 du chantier « pertinence »).
  const brandOf=(id:string)=>id.split("-")[0];
  const range=labA && labB || benchmarkA && benchmarkB ? null : rangeGap(posA,posB,brandOf(a.id)===brandOf(b.id));
  const presumed=new Set<string>();
  if(range){
    const high=range.high;
    const H=high==="a"?a:b, L=high==="a"?b:a;
    const zh=num(H.specs.optical_zoom)??1, zl=num(L.specs.optical_zoom)??1;
    const ch=num(H.specs.chip_score), cl=num(L.specs.chip_score);
    const strong=range.gap>=2;
    const frame=range.gap<1
      ? "Même famille, mais le "+H.name+" en est la version supérieure."
      : "Aucun test ne compare directement ces deux téléphones : l’avantage repose sur l’équipement publié.";
    const photoWhy=[
      zh>1 && zl<=1 ? "un téléobjectif que le "+L.name+" n’a pas" : "",
      hasWide(H) && singleLens(L) ? "un ultra grand-angle" : "",
      H.specs.ois===true && L.specs.ois!==true ? "une stabilisation optique" : "",
      ch && cl && ch-cl>=15 ? "une puce bien plus puissante pour traiter l’image" : ""
    ].filter(Boolean);
    const videoWhy=[
      video4k60(H.specs) && !video4k60(L.specs) ? (/8K/i.test(str(H.specs.video)??"")?"la 8K et la 4K à 60 images par seconde":"la 4K à 60 images par seconde") : "",
      H.specs.ois===true && L.specs.ois!==true ? "une stabilisation optique" : "",
      ch && cl && ch-cl>=15 ? "plus de puissance pour traiter la vidéo" : ""
    ].filter(Boolean);
    const list=(items:string[])=>items.length<2?items[0]??"":items.slice(0,-1).join(", ")+" et "+items.at(-1);
    for(const [index,why] of [[0,photoWhy],[1,videoWhy]] as const){
      const row=rows[index];
      // La gamme seule ne prouve rien en photo ni en vidéo : sans équipement supérieur publié, pas de gagnant.
      if(row.side || !why.length) continue;
      row.side=high; presumed.add(row.key);
      row.benefit=index===0?"la photo":"la vidéo";
      const verdict=index===1
        ? (strong?"En vidéo aussi, le "+H.name+" est largement au-dessus.":"En vidéo aussi, le "+H.name+" garde l’avantage.")
        : strong ? "En photo, le "+H.name+" est largement au-dessus, surtout quand la lumière baisse."
        : range.gap<1 ? "En photo, il reste un cran au-dessus du "+L.name+"."
        : "En photo, le "+H.name+" garde l’avantage.";
      const lead=[index===0?frame:"",why.length?"Il a "+list([...why])+".":"",verdict].filter(Boolean).join(" ");
      const notes=row.body.split("\n").filter(l=>l.includes(" — "));
      row.body=[lead,...notes].join("\n");
    }
    if(presumed.size) strengths[high].push({key:"photo",phrase:"a un équipement photo et vidéo plus complet ("+list([...new Set([...photoWhy,...videoWhy])].slice(0,3))+")"});
  }
  // Même lignée : la génération suivante progresse, sauf concessions visibles dans les fiches (puce, mémoire).
  const family=lineage(a.id,b.id,a.release,b.release);
  const evolution=family?progress(family.newer==="a"?a:b,family.newer==="a"?b:a):null;
  const progressed=new Set<string>();
  let leaped=false;
  if(family && evolution && !evolution.regression && !range && !(labA && labB) && !(benchmarkA && benchmarkB)){
    const N=family.newer==="a"?a:b;
    const leap=(family.years??0)>=3;
    if(leap) leaped=true;
    for(const [index,field] of [[0,"photo"],[1,"video"]] as const){
      const row=rows[index];
      if(row.side) continue;
      row.side=family.newer; progressed.add(row.key);
      row.benefit=index===0?"la photo":"la vidéo";
      const why=evolution[field];
      const lead=why.length
        ? (leap ? "Avec "+family.years+" ans d’écart, le "+N.name+" progresse nettement : il a "+joinList(why)+"." : (family.steps>1?"Avec "+family.steps+" générations d’écart, le ":"Génération suivante oblige, le ")+N.name+" progresse un peu : il a "+joinList(why)+". Aucun test ne mesure encore l’écart, qui ne devrait pas être flagrant.")
        : (leap ? "Avec "+family.years+" ans d’écart, le "+N.name+" progresse, même si aucun test ne mesure encore l’écart." : (family.steps>1?"Avec "+family.steps+" générations d’écart, le ":"Génération suivante oblige, le ")+N.name+" progresse un peu, sans que l’écart soit flagrant. Aucun test ne le mesure encore.");
      row.body=[lead,...row.body.split("\n").filter(l=>l.includes(" — "))].join("\n");
    }
    strengths[family.newer].push({key:"photo",phrase:"progresse un peu en photo et en vidéo, comme souvent d’une génération à l’autre"});
  }
  const focusKey = ({ format: "une_main", suivi: "longevite" } as Record<string, string>)[priority] ?? priority;
  const order=["photo","nuit","video","power","soleil","charge","contraste","defilement","zoom","colors","lenses","zoom_quality","filmMain","filmZoom","filmWide","autonomie","battery_video","battery_web","offline","frontale","capteurs","longevite","jeux","wifi","os","prix","une_main"];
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
      advice=zoomSide==="a"?"Garde ton "+a.name+" si tu aimes prendre des photos de loin. "+(gain?"Le "+b.name+" est surtout intéressant pour "+gain.benefit+".":"Tu perdras en choix de cadrage en changeant."):"Le "+b.name+" est un bon choix si tu photographies souvent des sujets éloignés."+(loss?" En échange, tu perds sur "+loss.benefit+".":"");
    } else if (focus?.key==="photo" && !focus.side && zoomSide) {
      advice=zoomSide==="a"?"Garde ton "+a.name+" si tu photographies souvent de loin. Il garde l’avantage sur le zoom.":"Si tu photographies souvent de loin, le "+b.name+" te donnera plus de choix de cadrage. Pour les autres photos, les tests ne tranchent pas.";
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
        autonomie:batteryLines.length?"tient plus longtemps en usage réel":"tient plus longtemps selon l’étiquette européenne",
        zoom:"permet de photographier de plus loin grâce au zoom optique",
        video:"obtient de meilleurs résultats vidéo dans les tests",
        power:"a plus de puissance pour les applications exigeantes"
      };
      for(const row of ordered) if(row.side===side && byKey[row.key] && !features.some(f=>f.key===row.key) && !presumed.has(row.key) && !progressed.has(row.key)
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
      if(!keep.length && wins("autonomie",low) && measured) keep.push(batteryLines.length?"une meilleure autonomie en usage réel":"une meilleure autonomie selon l’étiquette européenne");
      const subject=(change && low==="a"?"Ton ":"Le ")+lower;
      const tail=keep.length?subject+" garde "+keep.join(" et ")+"."
        :ra && ra===rb && ra>=90?"Les deux écrans montent à "+ra+" Hz. Pour faire défiler tes messages, le changement sera moins visible.":"";
      advice=[intro,(change && high==="a"?"Ton ":"Le ")+upper+" prend l’avantage pour "+benefits+".",speed,tail].filter(Boolean).join(" ");
    } else if(change && intro) advice=intro+" "+advice;
  }
  function labelFor(key:string,side:Side){
    const win=!!side;
    if(range && presumed.has(key)) return advantage(win,range.gap,0,1.5,2.5);
    if(progressed.has(key)) return leaped?"Avantage":"Légère avance";
    if(key==="mainPhoto" && mainA && mainB) return advantage(win,Math.abs(mainA-mainB),4,10,20);
    if(key==="photo" && benchmarkA && benchmarkB) return advantage(win,Math.abs(benchmarkA.mainPhoto-benchmarkB.mainPhoto),4,10,20);
    if((key==="photo" || key==="video") && labA && labB){
      const i=key==="photo"?0:1;
      return advantage(win,Math.abs(labA[i]-labB[i]),4,10,25);
    }
    if(key==="zoom") return advantage(win);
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
    row.body=[main,zoomSide?"Pour photographier de loin, le "+better(zoomSide)+" a "+((zoomSide==="a"?tb:ta).length?"plus de téléobjectifs.":"un téléobjectif."):"",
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
  const shown=(focusKey!=="general" && topic.length?topic:ordered.filter(row=>(row.key!=="une_main" || row===focus || !!(wa && wb && Math.abs(wa-wb)>=20)) && (row===focus || row.key==="colors" || row.key==="lenses" || (row.key==="zoom" && za!==1) || row.side || row.key.startsWith("battery_") || row.body.includes(" — ") || (row.key==="autonomie" && baTest && bbTest) || (labA && labB && ["photo","video"].includes(row.key)) || (row.key==="video" && (va || vb)) || (row.key==="autonomie" && (ba || bb || measured)) || (row.key==="photo" && photo.side) || (row.key==="une_main" && wa && wb && Math.abs(wa-wb)>=20))));
  // Gains concrets de chaque côté, réutilisés par la page de résultats.
  const gainOut:{a:string[];b:string[]}={a:[],b:[]};
  // L’avis PickJust de la vue d’ensemble : les gains concrets de chaque côté, du plus parlant au moins parlant.
  if(focusKey==="general"){
    const pct=(x:number,y:number)=>{const r=Math.max(x,y)/Math.min(x,y); return r>=2.5?"environ "+Math.round(r)+" fois plus puissante":r>=1.9?"environ deux fois plus puissante":"environ "+Math.round((r-1)*100)+" % plus puissante";};
    const chipLabel=(p:DuelPhone)=>{const c=chipName(p), node=/^(\d+(?:[.,]\d+)?\s*nm)/.exec(str(p.specs.chip_node)??"")?.[1]; return c?c+(node?" (gravée en "+node+")":""):null;};
    const phrase=(row:Criterion):string|null=>{
      const side=row.side as "a"|"b";
      switch(row.key){
        case "photo": case "mainPhoto": return presumed.has(row.key)?"un équipement photo plus complet":progressed.has(row.key)?(leaped?"une photo plus aboutie":"une légère progression en photo"):"de meilleures photos dans les tests";
        case "video": return row.title==="Fluidité en 4K"?"la 4K à 60 images par seconde":presumed.has(row.key)?"une meilleure vidéo":progressed.has(row.key)?(leaped?"une vidéo plus aboutie":"une légère progression en vidéo"):"une meilleure vidéo dans les tests";
        case "nuit": return "des photos de nuit réputées";
        case "zoom": return (side==="a"?tb:ta).length?"plus de choix de cadrage en zoom":"un téléobjectif pour photographier de loin";
        case "power": case "fluidite": return null;
        case "autonomie": {
          const line=batteryLines.find(l=>l.side===side);
          const gapText=line ? /tient ([^(]+?) de plus/.exec(line.text)?.[1] : null;
          if(batteryLines.length) return "plus d’autonomie en usage réel"+(gapText?" ("+gapText+" de plus "+(/Internet/.test(line!.text)?"sur Internet":"en vidéo")+")":"");
          // Sans mesure réelle, on parle de la batterie, pas de l’étiquette européenne.
          const [mine,other]=side==="a"?[ba,bb]:[bb,ba];
          return mine && other && mine>=other*1.1 ? "une plus grosse batterie ("+mine.toLocaleString("fr-FR")+" mAh contre "+other.toLocaleString("fr-FR")+")" : null;
        }
        case "charge": {
          const fast=Math.max(qa??0,qb??0), slow=Math.min(qa??0,qb??0);
          return fast>=65 && fast>=slow*2 ? "une recharge très rapide ("+fast+" W contre "+slow+" W) : moins d’une heure pour une charge complète, en général" : "une recharge plus rapide ("+fast+" W contre "+slow+" W)";
        }
        case "soleil": return Math.max(na??0,nb??0)>=2500 ? "un écran lisible même en plein soleil" : "un écran plus lumineux dehors";
        case "defilement": return "un défilement plus fluide ("+Math.max(ra??0,rb??0)+" Hz contre "+Math.min(ra??0,rb??0)+" Hz)";
        case "contraste": return "un écran OLED aux noirs plus profonds";
        case "longevite": {
          const g=a.months!==null && b.months!==null ? Math.abs(a.months-b.months) : 0;
          return g>=24?"environ "+Math.round(g/12)+" ans de mises à jour en plus":g?g+" mois de mises à jour en plus":"des mises à jour plus longtemps";
        }
        case "lenses": return "de meilleures photos de groupe (ultra grand-angle)";
        case "frontale": return "une caméra frontale qui filme en 4K";
        case "capteurs": {
          const mine=sensorGaps.filter(g=>row.side==="a"?g.x>g.y:g.y>g.x);
          return mine.length?joinList(mine.map(g=>(g.k==="selfie"?"une ":"un ")+sensorNames[g.k]+" un peu plus défini"+(g.k==="selfie"?"e":"")+" ("+Math.max(g.x,g.y)+" Mpx contre "+Math.min(g.x,g.y)+")")):null;
        }
        case "prix": return "un prix plus bas";
        case "jeux": return rows.some(r=>r.key==="power" && r.side)?null:"plus de puissance en jeu";
        default: return null;
      }
    };
    const order=["photo","mainPhoto","video","power","fluidite","autonomie","charge","soleil","zoom","nuit","longevite","defilement","contraste","lenses","frontale","capteurs","jeux","prix"];
    const strong=(key:string)=>key==="charge" ? Math.max(qa??0,qb??0)>=Math.min(qa??0,qb??0)*2 && Math.max(qa??0,qb??0)>=65
      : key==="soleil" ? Math.max(na??0,nb??0)>=2500 && Math.min(na??0,nb??0)<=1800 : false;
    const weight=(key:string)=>strong(key)?2.5:key==="charge"?4.5:order.indexOf(key);
    const gainsOf=(side:"a"|"b")=>Array.from(new Set(ordered.filter(r=>r.side===side && order.includes(r.key))
      .sort((x,y)=>weight(x.key)-weight(y.key)).map(phrase).filter((x):x is string=>!!x)));
    const [ga2,gb2]=[gainsOf("a"),gainsOf("b")];
    const powerRow=ordered.find(r=>(r.key==="power" || r.key==="fluidite") && r.side);
    const chipSentence=(owner:"a"|"b")=>{
      if(!powerRow || powerRow.side!==owner || !pa || !pb) return "";
      const c=chipLabel(owner==="a"?a:b);
      return " Sa puce"+(c?" "+c:"")+" est "+pct(pa,pb)+" : plus fluide aujourd’hui, et plus de marge pour le rester des années.";
    };
    const capable=(posA.rank??0)>=3 && (posB.rank??0)>=3 ? "très bien" : (posA.rank??0)>=2 && (posB.rank??0)>=2 ? "bien" : "";
    // La puce a sa propre phrase pour le côté mis en avant ; sinon, elle rejoint la liste de l’autre.
    const lead2:"a"|"b"=change?"b":gb2.length>ga2.length?"b":"a";
    if(powerRow && powerRow.side!==lead2){
      const c=chipName(powerRow.side==="a"?a:b);
      (powerRow.side==="a"?ga2:gb2).splice(1,0,"plus de puissance"+(c?" (puce "+c+")":""));
    }
    gainOut.a=[...ga2]; gainOut.b=[...gb2];
    if(powerRow && powerRow.side===lead2 && pa && pb){
      const c=chipName(lead2==="a"?a:b);
      gainOut[lead2].splice(1,0,"une puce"+(c?" "+c:"")+" "+pct(pa,pb));
    }
    if(change){
      advice=gb2.length
        ? "Ce que le "+b.name+" t’apporte vraiment : "+joinList(gb2.slice(0,4))+"."+chipSentence("b")+" "
          +(ga2.length?"Tu perdrais "+joinList(ga2.slice(0,2))+".":"Tu ne perds rien d’important en changeant.")
        : "Le "+b.name+" ne t’apporte pas de gain net par rapport à ton "+a.name+"."+(ga2.length?" Ton téléphone garde même "+joinList(ga2.slice(0,2))+".":" Garde-le s’il te convient.");
    } else if(ga2.length || gb2.length){
      const [first,second]=lead2==="b"?["b","a"] as const:["a","b"] as const;
      const [g1,g2]=first==="a"?[ga2,gb2]:[gb2,ga2];
      advice="Le "+better(first)+" t’apporte "+joinList(g1.slice(0,4))+"."+chipSentence(first)
        +(g2.length?" Le "+better(second)+" garde "+joinList(g2.slice(0,2))+".":" Le "+better(second)+" n’a pas d’avantage net en face.");
    } else if(capable){
      advice="Ce sont deux téléphones qui photographient et filment "+capable+", de jour comme de nuit. Les tests disponibles ne les départagent pas : choisis selon le prix et le design.";
    }
    // Photo et vidéo à égalité entre deux bons téléphones : le dire plutôt que de laisser un blanc.
    if(capable && !family) for(const row of shown){
      if((row.key==="photo" || row.key==="video") && !row.side && !/de jour comme de nuit/.test(row.body))
      {
        const note="Aucun test ne montre que l’un fait mieux que l’autre, mais les deux "+(row.key==="video"?"filment":"photographient")+" "+capable+", de jour comme de nuit.";
        const lines=row.body.split("\n").filter(Boolean);
        row.body=(lines.length && !lines[0].includes(" — ") ? [lines[0]+" "+note,...lines.slice(1)] : [note,...lines]).join("\n");
      }
    }
  }
  // Même gamme, génération différente : relier les deux tests au lieu de les juxtaposer.
  if(family && evolution){
    const newer=family.newer, older:"a"|"b"=newer==="a"?"b":"a";
    const recent=better(newer), previous=better(older);
    const gap=family.years===1?"un an":family.years && family.years>1?family.years+" ans":"";
    const scores:Record<string,[number|null|undefined,number|null|undefined]>={
      photo:benchmarkA && benchmarkB?[benchmarkA.mainPhoto,benchmarkB.mainPhoto]:[labA?.[0],labB?.[0]],
      mainPhoto:[mainA,mainB], video:[labA?.[1],labB?.[1]]
    };
    for(const row of shown){
      if(!scores[row.key] || progressed.has(row.key) || (row.side && !evolution.regression)) continue;
      const [x,y]=scores[row.key];
      const field=row.key==="video"?"video":"photo";
      const why=evolution[field];
      const lead=typeof x==="number" && typeof y==="number" ? (x===y?null:x>y?"a":"b") : undefined;
      const close=typeof x==="number" && typeof y==="number" && Math.abs(x-y)<4;
      const note=evolution.regression
        ? "Fait rare, le "+recent+" fait des concessions ("+joinList(evolution.down.map(d=>d.replace(/ \(.*\)$/,"")))+"). Ne compte pas sur un progrès en "+(field==="video"?"vidéo":"photo")+" par rapport au "+previous+"."
        : lead===newer
          ? "Le "+recent+" garde une petite avance, logique pour "+(family.steps>1?"un modèle plus récent":"la génération suivante")+(why.length?" : il a "+joinList(why):"")+". L’écart reste difficile à voir à l’œil nu."
          : lead===older && !close
            ? "Dans ce test, le "+previous+" fait un peu mieux"+(why.length?", même si le "+recent+" a "+joinList(why):"")+"."
          : why.length
            ? "Le "+recent+" garde quand même une légère avance : il a "+joinList(why)+". La différence se voit peu à l’œil nu."
            : "Comme souvent d’une génération à l’autre, le "+recent+" garde une légère avance, difficile à voir à l’œil nu.";
      // Même lignée, sans concession : à résultats proches, le plus récent garde la légère avance.
      if(!evolution.regression && (lead!==older || close)){ row.side=newer; progressed.add(row.key); }
      const lines=row.body.split("\n").filter(Boolean);
      // Ne jamais coller la phrase à un avis attribué à un testeur.
      row.body=(lines.length && !lines[0].includes(" — ") ? [lines[0]+" "+note,...lines.slice(1)] : [note,...lines]).join("\n");
    }
    if(focusKey==="general"){
      const skip=["prix","une_main","longevite","os","colors"];
      const topic=(t:string)=>/^.[A-Z]/.test(t)?t:t.charAt(0).toLowerCase()+t.slice(1);
      const gains=(side:"a"|"b")=>Array.from(new Set(shown.filter(r=>r.side===side && !skip.includes(r.key)).map(r=>topic(r.title))));
      const up=gains(newer).slice(0,4), down=gains(older).slice(0,3);
      const retreat=evolution.regression || down.length>up.length;
      // Plusieurs générations d’écart : on nomme les modèles intermédiaires, ce n’est pas une relève directe.
      const middle=family.between.map(g=>recent.replace(new RegExp("(^|\\D)"+family.generation+"(?=\\D|$)"),"$1"+g)).filter(n=>n!==recent);
      const skipped=family.steps>1 && middle.length===family.steps-1;
      const intro=skipped
        ? "Le "+recent+" n’est pas le successeur direct du "+previous+" : entre les deux, il y a eu "+joinList(middle.map(n=>"le "+n))+". Il arrive "+(family.steps===2?"deux":family.steps===3?"trois":String(family.steps))+" générations plus tard"+(gap?", "+gap+" après":"")+"."
        : "Le "+recent+" prend la relève du "+previous+(gap?", sorti "+gap+" plus tôt dans la même gamme":" dans la même gamme")+".";
      const body=retreat
        ? intro+" Fait rare, le modèle le plus récent fait des concessions"+(evolution.down.length?" : "+joinList(evolution.down):" : "+joinList(down))+". Ce n’est pas une simple mise à jour, la marque a fait d’autres choix."
        : intro+((family.years??0)>=3?" En "+family.years+" ans, il progresse nettement":skipped?" Les progrès s’additionnent d’une génération à l’autre, mais restent souvent mesurés":" Comme souvent d’une génération à l’autre, il progresse par petites touches")+(up.length?" : "+joinList(up):"")+"."
          +(down.length?" Le "+previous+" garde l’avantage sur ce point : "+joinList(down)+".":"")
          +((family.years??0)>=3?"":" Au quotidien, beaucoup de ces écarts se voient peu à l’œil nu.");
      const own="Le "+recent+" ";
      advice=retreat?"Plus récent, le "+recent+" n’est pas meilleur partout que le "+previous+". "+advice
        :skipped?(advice.startsWith(own)?(family.steps===2?"Deux":"Plusieurs")+" générations après le "+previous+", le "+recent+" "+advice.slice(own.length):"Le "+recent+" arrive "+(family.steps===2?"deux":"plusieurs")+" générations après le "+previous+". "+advice)
        :advice.startsWith(own)?"Successeur du "+previous+", le "+recent+" "+advice.slice(own.length)
        :"Le "+recent+" succède au "+previous+". "+advice;
      shown.unshift({key:"generation",title:retreat?"Un successeur en retrait":skipped?(family.steps===2?"Deux":family.steps===3?"Trois":family.steps)+" générations d’écart":family.years && family.years>1?family.years+" ans d’écart dans la même gamme":"Une génération d’écart",side:null,benefit:"",body});
    }
  }
  if(!family && focusKey==="general" && posA.rank!==undefined && posB.rank!==undefined && posA.rank!==posB.rank){
    const high:"a"|"b"=posA.rank>posB.rank?"a":"b";
    const PH=high==="a"?posA:posB, PL=high==="a"?posB:posA;
    const H=better(high), L=better(high==="a"?"b":"a");
    const level=(p:typeof PH)=>(p.top?"la version la plus haut de gamme de sa famille":p.tier===0?"un modèle d’entrée de gamme":"un "+p.label.toLowerCase())+(p.year?" ("+p.year+")":"");
    const age=PH.year!==null && PL.year!==null ? PL.year-PH.year : 0;
    const spread=range ?? rangeGap(posA,posB,brandOf(a.id)===brandOf(b.id));
    const body=spread
      ? (spread.gap<1
        ? "Le "+H+" est le modèle le plus haut placé de cette famille"+(PH.year?" en "+PH.year:"")+" : équipement photo plus complet et finitions plus soignées."
        : "Le "+H+" est "+level(PH)+", le "+L+" "+level(PL)+". "+(spread.gap>=2
          ? "Ils ne jouent pas dans la même catégorie : appareil photo, écran, puissance et finitions sont d’un autre niveau sur le "+H+", même sans test qui les compare directement."
          : "Le "+L+" fait des concessions pour coûter moins cher : appareil photo plus simple, finitions plus modestes ou puce moins puissante."))
      : age>0
        ? "Le "+H+" était "+level(PH)+", mais le "+L+" est sorti "+age+" an"+(age>1?"s":"")+" plus tard. Le temps a réduit l’écart : fie-toi surtout aux mesures ci-dessous."
        : "";
    if(body) shown.unshift({key:"generation",title:spread && spread.gap<1?"Même famille, version supérieure":"Pas la même gamme",side:null,benefit:"",body});
    if(spread && spread.gap>=1 && !/même gamme/.test(advice))
      advice=advice.startsWith("Le "+H+" t’apporte ") ? "Une gamme au-dessus, le "+H+" "+advice.slice(("Le "+H+" ").length) : "Le "+H+" joue dans une gamme au-dessus. "+advice;
  }
  if(family && evolution && !evolution.regression && (focusKey==="video" || focusKey==="photo") && /pas d’avantage clair/.test(advice)
     && shown.some(r=>progressed.has(r.key) && r.side===family.newer)){
    const aspect=focusKey==="video"?"en vidéo":"en photo";
    advice="Le "+better(family.newer)+" garde une légère avance "+aspect+", comme souvent d’une génération à l’autre. Au quotidien, l’écart se voit peu.";
  }
  // Resituer un ancien modèle dans son année : ses tests le comparaient aux téléphones de l’époque.
  for(const [p,other] of [[a,b],[b,a]] as const){
    const e=era(p.id,p.release), o=positioning(other.id,other.release);
    if(!e || o.year===null || o.year-e.year!<2) continue;
    const excellent=e.top || p.reviews.photo?.verdict==="tres_bon" || p.reviews.video?.verdict==="tres_bon";
    for(const row of shown){
      const aspect=row.key==="video"?"video":"photo";
      if(!["photo","mainPhoto","video"].includes(row.key) || !(row.body.includes(p.name) || p.reviews[aspect])) continue;
      const critic=row.body.includes(other.name+" — ") && (family || positioning(other.id,other.release).tier!>=e.tier!);
      row.body+=critic
        ? "\nChaque test juge un téléphone face aux modèles de son époque : ceux du "+p.name+" datent de "+e.year+". Les réserves sur le "+other.name+" sont formulées face aux meilleurs de "+o.year+" ; sur ces points, le "+p.name+", plus ancien, ne fait en général pas mieux."
        : "\nLes avis sur le "+p.name+" datent de sa sortie, en "+e.year+".";
    }
    if(focusKey==="general"){
      const note=eraNote(p.name,e,"en photo et en vidéo",excellent);
      const lead=shown.find(r=>r.key==="generation");
      if(lead) lead.body+=" "+note;
      // Plus récent ne veut pas dire meilleur : un modèle d’une gamme en dessous ne « répond » pas aux exigences d’un haut de gamme.
      const below=o.tier!==undefined && e.tier!==undefined && o.tier<e.tier;
      const kind=(t:number|undefined)=>t===undefined?"":["un modèle d’entrée de gamme","un milieu de gamme","un milieu de gamme supérieur","un haut de gamme"][t];
      // « Exigences plus élevées » : seulement pour un haut de gamme de l’année ; sinon, on dit simplement ce qu’il est.
      const flagship=o.tier===3;
      const today=below
        ?" Le "+other.name+", sorti en "+o.year+", est plus récent, mais c’est "+kind(o.tier)+"."
        :flagship?" Le "+other.name+", haut de gamme sorti en "+o.year+", répond aux exigences d’aujourd’hui."
        :o.tier!==undefined?" Le "+other.name+" est "+kind(o.tier)+" sorti en "+o.year+".":" Le "+other.name+" est sorti en "+o.year+".";
      if(!lead) shown.unshift({key:"generation",title:"Deux époques",side:null,benefit:"",body:note+today});
      const then=e.tier===3
        ? " Le "+p.name+" était l’un des haut de gamme phares de "+e.year+" et reste un très bon téléphone aujourd’hui."
        : " Le "+p.name+" était "+kind(e.tier)+" de "+e.year+".";
      advice+=then+(below
        ? " Le "+other.name+" est plus récent, mais c’est "+kind(o.tier)+" de "+o.year+" : sa date de sortie ne compense pas l’écart de gamme."
        : flagship ? " Le "+other.name+", haut de gamme de "+o.year+", répond aux exigences plus élevées de son année."
        : o.tier!==undefined ? " Le "+other.name+" est "+kind(o.tier)+" de "+o.year+" : plus récent, il profite des progrès de sa gamme."
        : " Le "+other.name+" est sorti en "+o.year+".");
    }
  }
  return {
    gains: gainOut,
    filtered: focusKey!=="general" && topic.length>0,
    rows: shown.map(({ title, side, body, key }) => ({ lead: key==="generation", label: (key==="mainPhoto" && mainA===mainB && (wideSide || zoomSide)) || key==="photo" && closePhoto && (wideSide || zoomSide) && !side ? "" : labelFor(key,side), title, win: side === "a" ? a.name : side === "b" ? b.name : "", body: elide(body) })),
    advice: elide(advice.trim()),
  };
}

