"use client";
import { CameraTests } from "./CameraTests";
import { positioning } from "@/lib/duelContext";
import { useState } from "react";
import { summary, type DuelPhone } from "@/lib/duelSummary";
import type { Visual } from "@/lib/visual";
import { PhoneVisual } from "./PhoneVisual";
import { Upgrade } from "./Upgrade";
import { elide } from "@/lib/elide";

type Phone = DuelPhone & { visual: Visual; href: string };
const profiles = {general:"Vue d’ensemble",photo:"Photo",zoom:"Zoom de loin",colors:"Couleurs entre objectifs",lenses:"Ultra grand-angle",filmMain:"Vidéo au quotidien",filmZoom:"Filmer de loin",filmWide:"Filmer un groupe",video:"Vidéo",une_main:"Prise en main",longevite:"Garder longtemps",autonomie:"Autonomie",jeux:"Jeux",battery_video:"Autonomie en vidéo",battery_web:"Autonomie sur Internet",prix:"Prix",fluidite:"Fluidité",ecran:"Écran",resistance:"Résistance"};

export function Duel({ phones, current, priority }: { phones: Phone[]; current:string; priority:string }) {
  const [focus, choose] = useState(priority);
  const [pair, select] = useState("01");
  const [owned, own] = useState(current);
  const [first, second] = pair.split("").map(n=>phones[Number(n)]);
  if (!first || !second || first.id===second.id) return null;
  const [a,b] = owned===second.id ? [second,first] : [first,second];
  const change = owned===a.id;
  const camera = focus==="photo" || focus==="video" || focus==="colors" ? focus : null;
  const result = summary(a,b,focus,change);
  const sources = [a,b].map(phone=>Array.from(new Map(Object.values(phone.reviews).flatMap(r=>r.sources).map(s=>[s.url,s.source]))));
  const prominent=(r:typeof result.rows[number])=>r.lead?2:Number(!!r.win && r.title!=="Prise en main");
  const displayed=result.filtered ? result.rows : [...result.rows].sort((x,y)=>prominent(y)-prominent(x));
  const renderRow=(row:typeof result.rows[number])=>{
    const level=row.label==="Avantage majeur"?3:row.label==="Net avantage"?2:1;
    return <div key={row.title} className="pj-criterion">
      <div className="pj-criterion-heading">
        <h3>{row.title}</h3>
        {row.win ? <div className="pj-verdict">
          <span className="pj-badge">
            <span className="pj-meter" aria-hidden="true">{[1,2,3].map(n=><i key={n} className={n<=level?"filled":""}/>)}</span>
            {row.label}
          </span>
          <span className="pj-winner">{row.win}</span>
        </div> : row.label && <span className="text-muted text-sm">{row.label}</span>}
      </div>
      <p className="whitespace-pre-line">{row.body}</p>
    </div>;
  };
  return <section className="pj-duel mx-auto my-6 max-w-3xl bg-panel rounded-3xl border border-line p-4 sm:p-6">
    {phones.length===3 && <select aria-label="Duo à examiner" value={pair} onChange={e=>{select(e.target.value); own(""); choose(priority)}}>
      {["01","02","12"].map(p=><option key={p} value={p}>{p.split("").map(n=>phones[Number(n)].name).join(" ou ")}</option>)}
    </select>}
    <div className="grid grid-cols-2 gap-6 text-center relative my-3">
      {[a,b].map((p,i)=><div key={p.id} className="min-w-0">
        <small className="text-muted">{change ? i ? "Modèle envisagé" : "Ton téléphone" : "Modèle "+(i+1)}</small>
        <a href={p.href} className="block font-bold">
          <PhoneVisual visual={p.visual} alt={p.name} stage showcase eager className="mx-auto w-2/3 max-w-32 aspect-[100/136] my-2"/>
          {p.name}
        </a>
        <span className="block text-sm text-muted">{[positioning(p.id,p.release).label,p.release?.slice(0,4)].filter(Boolean).join(" · ")}</span>
        {!change && <button className="text-sm underline min-h-11" onClick={()=>own(p.id)} aria-label={elide("Je possède le "+p.name)}>C’est le mien</button>}
      </div>)}
      {change && <button className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-panel rounded-full border border-line min-h-11 min-w-11 px-2" onClick={()=>own(b.id)} aria-label="Inverser les téléphones">⇄ <span className="hidden sm:inline">Inverser</span></button>}
    </div>
    <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
      <h2 className="text-xl font-bold">Ce qui change pour toi</h2>
      <select aria-label="Ta priorité" value={focus} onChange={e=>choose(e.target.value)}>
        {Object.entries(profiles).filter(([v])=>v.startsWith("film") ? !!(a.evidence?.scores && b.evidence?.scores) : v==="lenses" ? !!((a.evidence?.benchmarks && b.evidence?.benchmarks) || result.rows.some(r=>r.title==="Photos de groupe") || a.evidence?.observations.length || b.evidence?.observations.length || (a.evidence?.scores && b.evidence?.scores && Math.abs(a.evidence.scores[2]-b.evidence.scores[2])>=3)) : v==="zoom" ? !!(a.specs.optical_zoom && b.specs.optical_zoom) : !v.startsWith("battery_") || (a.evidence?.endurance && b.evidence?.endurance) || (a.evidence?.playback && b.evidence?.playback)).map(([v,label])=><option key={v} value={v}>{label}</option>)}
      </select>
    </div>
    {result.filtered && <button className="underline text-sm min-h-11" onClick={()=>choose("general")}>Retour à la vue d’ensemble</button>}
    <div aria-live="polite">
      {(result.filtered ? result.rows : displayed.slice(0,4)).map(renderRow)}
      <div className="pj-advice rounded-xl p-4"><h3 className="font-bold"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="m7.5 12 3 3 6-6"/></svg>L’avis PickJust</h3><p className="mt-1">{result.advice}</p></div>
    </div>
    {camera && <details key={camera} className="mt-4">
      <summary className="cursor-pointer font-semibold">Voir les tests {camera==="photo"?"photo":camera==="video"?"vidéo":"sur les couleurs"} en détail</summary>
      <div className="grid gap-5 mt-4 md:grid-cols-2">{[a,b].map(p=><CameraTests key={p.id} phone={p} aspect={camera}/>)}</div>
      {camera!=="colors" && <p className="text-sm text-muted mt-3">Compare les indices d’un même objectif entre téléphones. Chaque objectif a son propre barème.</p>}
    </details>}
    {!result.filtered && result.rows.length>4 && <details className="mt-4"><summary className="cursor-pointer font-semibold">Voir les autres différences ({result.rows.length-4})</summary>{displayed.slice(4).map(renderRow)}</details>}
    <details className="mt-4 text-sm text-muted"><summary className="cursor-pointer">Sources et limites</summary>
      <p>Les gammes sont une estimation de PickJust selon la famille à sa sortie. Un bon avis dans une gamme ne suffit pas à battre un autre téléphone. Les écarts indiqués reposent sur des mesures comparables ou des fonctions précises. Les illustrations sont indicatives lorsqu’une photo manque. Les avis groupés résument au moins deux médias. Les observations individuelles sont attribuées à leur testeur. Les mesures européennes et les tests en continu sont présentés séparément.</p>
      {[a,b].map(p=><div key={p.id} className="mt-3">
        {p.evidence?.benchmarks && <a className="underline block" href={p.evidence.benchmarks.url}>{p.name} · PhoneArena · Geekbench 6 multicœur {p.evidence.benchmarks.multi} · photo principale {p.evidence.benchmarks.mainPhoto} · relevé du 17/12/2026</a>}
        {p.evidence?.mainPhoto && !p.evidence.benchmarks && <a className="underline block" href="https://www.phonearena.com/phones/benchmarks/camera">{p.name} · PhoneArena · photo à 1× {p.evidence.mainPhoto} · relevé du 17/12/2026</a>}
        {p.evidence?.scores && <a className="underline block" href="https://www.phonearena.com/phones/benchmarks/camera">{p.name} · PhoneArena · photo {p.evidence.scores[0]}, vidéo {p.evidence.scores[1]} · ultra grand-angle {p.evidence.scores[2]} · zoom {p.evidence.scores[3]} · vidéo (principal, ultra grand-angle, zoom) {p.evidence.scores.slice(4).join(", ")} · relevé du 16/12/2026</a>}
        {[...new Map([...(p.evidence?.colors??[]),...(p.evidence?.notes??[]),...(p.evidence?.observations??[]),...(p.evidence?.individual??[])].map(n=>[n.url+n.aspect,n])).values()].map(note=><a className="underline block" key={note.url+note.aspect} href={note.url}>{p.name} · {note.aspect==="color"?"couleurs":note.aspect} · {note.source} · {note.date==="2026-12-16"?"consulté le ":""}{note.date}</a>)}
        {p.evidence?.playback && <a className="underline block" href={p.evidence.playback.url}>{p.name} · Notebookcheck · navigation et film téléchargé · {p.evidence.playback.date}</a>}
        {p.evidence?.endurance && <a className="underline block" href={p.evidence.endurance.url}>{p.name} · {p.evidence.endurance.protocol} · {p.evidence.endurance.date}</a>}
      </div>)}
      {[a,b].some(p=>p.id==="xiaomi-17-ultra") && <a className="underline block" href="https://www.mi.com/fr/product/xiaomi-17-ultra/specs/">Xiaomi France · capteur principal de type 1 pouce</a>}
      <p>Un téléobjectif rapproche le sujet grâce à son objectif. Entre deux niveaux de zoom optique, le téléphone peut agrandir l’image numériquement. Le soir, le résultat dépend aussi de la lumière.</p>
      <p>PickJust retient un écart d’au moins 5 points pour la photo ou la vidéo et 3 points pour le zoom ou l’ultra grand-angle. Les couleurs entre objectifs sont décrites uniquement quand un essai les compare. Un avis isolé ne désigne pas de gagnant. Pour les tests de batterie, il faut dépasser 20 minutes et 5 % de la durée la plus longue.</p>
      {[a,b].map((p,i)=><p key={p.id} className="mt-2"><a className="underline" href={p.href}>Fiche et sources du {p.name}</a>{sources[i].map(([url,name])=><a className="underline ml-3" key={url} href={url}>{name}</a>)}</p>)}
    </details>
    {change && <button className="underline text-sm min-h-11" onClick={()=>own("")}>Comparer sans téléphone actuel</button>}
    {!result.filtered && <details className="mt-2"><summary className="cursor-pointer">Voir les écarts chiffrés</summary>
      <Upgrade phones={[a,b].map(p=>({id:p.id,name:p.name,data:{...Object.fromEntries(["weight_g","refresh_hz","screen_in","width_mm","charge_w"].map(k=>[k,typeof p.specs[k]==="number"?p.specs[k]:null])),storage:p.storage}}))} change={change}/>
    </details>}
  </section>;
}
