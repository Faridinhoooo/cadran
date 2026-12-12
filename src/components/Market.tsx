import {loadHistory,isStale,stats,type Series,MIN_HISTORY_DAYS} from "@/lib/price-history";
import {euros,dateFr} from "@/lib/format";
import type {ModelSummary} from "@/lib/queries";
import Link from "next/link";
import {PhoneVisual} from "./PhoneVisual";
import {cardVisual} from "@/lib/visual";

export function PriceSignal({series}:{series:Series}){
 const s=stats(series);
 const prev=series.points.at(-2);
 const diff=prev?Math.round((s.current-prev[1])*100)/100:0;
 const stable=s.highest===s.lowest;
 const label=stable?"Prix stable":s.atLowest?"Au plus bas du suivi":s.current===s.highest?"Au plus haut du suivi":"Entre le minimum et le maximum";
 return <div className="pj-signal">
 {isStale(s.last)?<strong>Relevé ancien</strong>:s.days>=MIN_HISTORY_DAYS?<strong>{label}</strong>:<strong>Suivi en cours · {s.days} j sur {MIN_HISTORY_DAYS}</strong>}
 {prev&&<p>{diff<0?"Baisse":"Hausse"} de {euros(Math.abs(diff))} le {dateFr(series.points[series.points.length-1][0])} par rapport au prix précédent.</p>}
 <div><span>Minimum <b>{euros(s.lowest)}</b></span><span>Maximum <b>{euros(s.highest)}</b></span></div>
 </div>
}
export function Drops({models}:{models:ModelSummary[]}){
 const history=loadHistory();
 const recent=models.flatMap(m=>m.storages.flatMap(go=>{
   const s=history[m.id+"-"+go]?.neuf;
   if(!s||isStale(s.last)||s.points.length<2)return [];
   const [day,now]=s.points[s.points.length-1],prev=s.points[s.points.length-2][1];
   if(now>=prev||Date.parse(s.last)-Date.parse(day)>7*864e5)return [];
   return [{m,go,day,now,prev,last:s.last}];
 })).sort((a,b)=>b.day.localeCompare(a.day)||(b.prev-b.now)-(a.prev-a.now));
 const picks=recent.filter((x,i)=>recent.findIndex(y=>y.m.id===x.m.id)===i).slice(0,3);
 if(!picks.length)return null;
 return <section className="drop-area mx-auto max-w-6xl px-5 sm:px-8" id="baisses">
 <p className="eyebrow">Suivi des prix · Neuf</p><h2 className="display">Les baisses récentes</h2>
 <p className="text-muted text-sm">Évolution du prix relevé pour la même capacité. Frais inclus quand ils sont connus. Disponibilité à vérifier.</p>
 <div>{picks.map(({m,go,now,prev,last,day})=><Link className="drop-item" key={m.id} href={`/telephone/${m.id}?go=${go}#historique`}>
 <PhoneVisual visual={cardVisual(m.thumb,m.form_factor,m.brand_id,m.id)} alt={m.name} className="w-full h-full rounded-xl" bare stage/>
 <div><small>−{euros(prev-now)} le {dateFr(day)}</small><h3>{m.name}</h3><span>{go} Go · Neuf</span>
 <p><b>{euros(now)}</b> <s>{euros(prev)}</s></p><span>Relevé le {dateFr(last)}</span></div></Link>)}</div>
 </section>
}
