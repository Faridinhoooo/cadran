"use client";
import { IconExternal, IconNext } from "@/components/Icons";
import {useState} from "react";
import Link from "next/link";
import s from "./travel.module.css";

type Device={id:string;name:string;value:boolean|null;verified:boolean;source:string|null};
const clean=(v:string)=>v.normalize("NFD").toLowerCase().replace(/plus/g,"+").replace(/[^a-z0-9+]/g,"");

export default function Compatibility({phones}:{phones:Device[]}){
  const [query,setQuery]=useState("");
  const [picked,setPicked]=useState<Device>();
  const q=clean(query);
  const hits=q?phones.filter(p=>clean(p.name).includes(q)).sort((a,b)=>a.name.length-b.name.length):[];
  const result=picked??hits.find(p=>clean(p.name)===q);
  function choose(p:Device){setQuery(p.name);setPicked(p)}
  return <details className={s.checker}>
    <summary>Mon smartphone est-il compatible eSIM ?</summary>
    <p>Choisis la version exacte de ton téléphone parmi les {phones.length} modèles du catalogue.</p>
    <label className={s.input}>
      <input type="search" aria-label="Modèle de smartphone" placeholder="Ex. iPhone 15, Galaxy S23…" value={query} onChange={e=>{setQuery(e.target.value);setPicked(undefined)}}/>
    </label>
    <div aria-live="polite">
      {result&&<div className={s.verdict}>
        <h3>{result.name}</h3>
        <strong>{result.value===null?"Compatibilité à vérifier":result.verified?
          result.value?"Compatible eSIM":"eSIM non prise en charge":
          result.value?"Compatibilité probable, à confirmer":"Modèle signalé sans eSIM, à confirmer"}</strong>
        <p>La compatibilité peut varier selon le pays d’achat et la référence. Vérifie la présence de « Ajouter une eSIM » dans les réglages de ta ligne mobile avant de commander.</p>
        <Link href={"/telephone/"+result.id}>Voir la fiche <IconNext /></Link>
        {result.source&&<a href={result.source} target="_blank" rel="noopener noreferrer">Consulter la source <IconExternal /></a>}
      </div>}
      {q&&!hits.length&&<p>Modèle introuvable. Essaie une référence plus courte ou vérifie les réglages de ton téléphone.</p>}
    </div>
    {!picked&&hits.filter(p=>p!==result).slice(0,6).map(p=><button type="button" className={s.hit} key={p.id} onClick={()=>choose(p)}>{p.name} <span><IconNext /></span></button>)}
  </details>;
}
