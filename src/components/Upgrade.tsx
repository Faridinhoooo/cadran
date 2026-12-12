"use client";
import {useState} from "react";
type Phone={name:string;id:string;data:Record<string,number|null>};
const metrics=[
 ["weight_g","Poids","g","Plus léger","Plus lourd"],
 ["refresh_hz","Fréquence de l’écran","Hz","Fréquence réduite","Fréquence supérieure"],
 ["storage","Stockage","Go","Moins de place","Plus de place"],
 ["screen_in","Diagonale","″","Écran plus petit","Écran plus grand"],
 ["width_mm","Largeur","mm","Plus étroit","Plus large"],
 ["charge_w","Puissance de charge","W","Puissance réduite","Puissance supérieure"]
];
const fmt=(n:number)=>n.toLocaleString("fr-FR",{maximumFractionDigits:2});
export function Upgrade({phones}:{phones:Phone[]}){
 const [reverse,flip]=useState(false);
 const [focus,choose]=useState("weight_g");
 const [a,b]=reverse?[phones[1],phones[0]]:phones;
 const rows=metrics.flatMap(([key,label,unit,less,more])=>{
  const before=a.data[key],after=b.data[key];
  if(!before||!after)return [];
  const d=Math.round((after-before)*100)/100;
  return [{key,label,unit,before,after,d,change:d===0?"Identique":d>0?more:less}];
 });
 if(!rows.length)return null;
 const r=rows.find(x=>x.key===focus)??rows[0];
 return <section className="upgrade" aria-label="Diagnostic de changement">
  <div className="up-top"><h2 className="display">Ça vaut le coup de changer ?</h2><button onClick={()=>flip(!reverse)} aria-label="Inverser les deux modèles">⇄ Inverser</button></div>
  <div className="up-pair"><p><small>Ton téléphone</small>{a.name}</p><span aria-hidden>→</span><p><small>Modèle envisagé</small>{b.name}</p></div>
  <div className="up-tabs" role="group" aria-label="Ta priorité">{rows.map(x=><button key={x.key} aria-pressed={x.key===r.key} onClick={()=>choose(x.key)}>{x.label}</button>)}</div>
  <div className="up-read" aria-live="polite">
    <div><small>{r.label}</small><strong>{r.d===0?"Identique":(r.d>0?"+":"−")+fmt(Math.abs(r.d))+" "+r.unit}</strong>
    <p>{r.d===0?"Aucun changement sur ce critère.":b.name+" · "+r.change.toLowerCase()+"."}</p></div>
    <div>{[a,b].map((m,i)=>{const n=i?r.after:r.before;return <div className="up-bar" key={m.id}><div>{m.name}<b>{fmt(n)} {r.unit}</b></div><i style={{width:100*n/Math.max(r.before,r.after)+"%"}}/></div>})}</div>
  </div>
  <p className="up-note">{r.key==="charge_w"?"La puissance maximale ne donne pas le temps de charge réel.":r.key==="refresh_hz"?"La fréquence maximale dépend du contenu et des réglages.":r.key==="storage"?"Les capacités sont celles sélectionnées dans les fiches ci-dessous.":"Seuls les critères connus pour les deux modèles sont comparés."}</p>
 </section>
}
