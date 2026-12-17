import fieldNotes from "../../data/sources/duel-field-notes.json";
import { testFlaws } from "./test-flaws";
import primary from "../../data/sources/duel-main-photo.json";
import east from "../../data/sources/duel-east2.json";
import west from "../../data/sources/duel-west2.json";
import galaxy from "../../data/sources/duel-galaxy2.json";
import optics from "../../data/sources/duel-optics.json";
import notebook from "../../data/sources/duel-endurance.json";
import mobile from "../../data/sources/duel-mobile.json";
import asia from "../../data/sources/duel-asia.json";
import lab from "../../data/sources/duel-camera.json";
import reviews from "../../data/sources/reviews.json";
import color from "../../data/sources/duel-color.json";
import lenses from "../../data/sources/duel-lenses.json";
import video from "../../data/sources/duel-video.json";
import photo from "../../data/sources/duel-photo.json";
import battery from "../../data/sources/duel-battery.json";

type Note = {axes?:string; aspect:string; text:string; source:string; url:string; date:string};
type Battery = (typeof battery)[keyof typeof battery];
// PhoneArena Camera Score, colonnes Photo et Video relevées le 16/12/2026.
// Uniquement les modules photo. Les variantes de batterie sont traitées séparément.
// Ordre des colonnes : photo, vidéo, ultra grand-angle photo, zoom photo, puis vidéo principale, ultra grand-angle vidéo et zoom vidéo.
const scores: Record<string,number[]> = lab;
type PressEntry={source:string;url:string;checked?:string;photo?:string;video?:string;autonomie?:string};
// PhoneArena, même protocole pour le processeur et les photos à 1×.
const phoneTests:Record<string,{multi:number;mainPhoto:number;wide:boolean;url:string}>={
  "apple-iphone-17e":{multi:9054,mainPhoto:82,wide:false,url:"https://www.phonearena.com/reviews/apple-iphone-17e-review_id7908"},
  "samsung-galaxy-a26-5g":{multi:2821,mainPhoto:66,wide:true,url:"https://www.phonearena.com/reviews/samsung-galaxy-a26-review_id7069"}
};
export function evidence(id:string, capacity:unknown) {
  const entries=(reviews.models as Record<string,PressEntry[]>)[id]??[];
  const individual=(["photo","video","autonomie"] as const).flatMap(aspect=>{
    const values=entries.filter(item=>item[aspect]);
    if(values.length!==1) return [];
    const item=values[0];
    const label=({tres_bon:"très favorable",correct:"plutôt favorable",faible:"réservé"} as Record<string,string>)[item[aspect]!];
    return label?[{aspect,source:item.source,url:item.url,date:item.checked??"",text:"Avis "+label+" de "+item.source+"."}]:[];
  });
  const fresh=(fieldNotes as Record<string,Note[]>)[id]??[];
  const additions=[mobile,asia,optics,east,west,galaxy].flatMap(data=>(data as Record<string,Note[]>)[id]??[]);
  const notes = [photo,video].flatMap(data => (data as Record<string,Note[]>)[id] ?? []);
  const observations = [color,lenses].flatMap(data => (data as Record<string,Note[]>)[id] ?? []);
  notes.push(...fresh.filter(n=>n.aspect!=="color"));
  notes.push(...additions.filter(n=>n.aspect==="video"));
  observations.push(...additions.filter(n=>n.aspect==="photo"));
  const colors=[...fresh,...additions].filter(n=>n.aspect==="color");
  for(const n of notes) if(n.aspect==="video" && n.axes?.includes("C") && !colors.some(c=>c.url===n.url)) colors.push({...n,aspect:"color",text:"En vidéo, "+n.text[0].toLowerCase()+n.text.slice(1)});
  // Seulement les essais qui décrivent le passage entre les objectifs.
  if(["samsung-galaxy-a56-5g","samsung-galaxy-s26-ultra","apple-iphone-16-pro","apple-iphone-16-pro-max","apple-iphone-17-pro","apple-iphone-17-pro-max","oneplus-15","oppo-find-x9-pro","oppo-find-x9-ultra"].includes(id) && observations[0]){
    colors.push({...observations.shift()!,aspect:"color"});
  }
  const test = (battery as Record<string,Battery>)[id];
  // Samsung France publie les capacités minimales et typiques pour la même batterie.
  const nominal:Record<string,number>={"samsung-galaxy-s26-ultra":4855,"samsung-galaxy-a57-5g":4905};
  const endurance = test && (test.capacity===capacity || (test.capacity===5000 && typeof capacity==="number" && nominal[id]===capacity)) ? test : undefined;
  const local=(notebook as Record<string,Battery>)[id];
  const playback=local && local.capacity===capacity ? local : undefined;
  const mainPhoto=(primary as Record<string,number>)[id] ?? phoneTests[id]?.mainPhoto;
  const limits=testFlaws(id).filter(f=>f.aspect);
  return {limits,mainPhoto,benchmarks:phoneTests[id],colors, playback, notes, individual, observations, endurance, scores:scores[id]};
}
