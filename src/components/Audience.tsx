"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";

const measurement=process.env.NEXT_PUBLIC_GA_ID ?? "G-519HRMRPVY";
const key=measurement?"pj-audience-v2":"pj-audience-v1";
let started=false;
let previous="";
function GoogleVisits(){
  const path=usePathname();
  useEffect(()=>{
    if(!measurement || !/^G-[A-Z0-9]+$/.test(measurement) || choice()!=="yes" ||
      !["pickjust.fr","www.pickjust.fr"].includes(location.hostname))return;
    const w=window as Window & {dataLayer?:unknown[]};
    w.dataLayer??=[];
    // gtag attend un objet Arguments dans la file.
    function tag(...args:unknown[]){
      // eslint-disable-next-line prefer-rest-params -- format officiel gtag
      if(args.length) w.dataLayer!.push(arguments);
    }
    const page_location=location.origin+path;
    if(!started){
      started=true;
      tag("js",new Date());
      tag("config",measurement,{send_page_view:false,page_location,allow_google_signals:false,
        allow_ad_personalization_signals:false,cookie_expires:15552000,cookie_update:false});
      const script=document.createElement("script");
      script.async=true;
      script.src="https://www.googletagmanager.com/gtag/js?id="+measurement;
      document.head.appendChild(script);
    }
    if(previous!==path){
      previous=path;
      tag("event","page_view",{page_location,page_referrer:document.referrer.split(/[?#]/)[0]});
    }
  },[path]);
  return null;
}
function choice(){
  try{return localStorage.getItem(key)??""}catch{return "no"}
}
function subscribe(update:()=>void){
  function change(e:StorageEvent){
    if(e.key!==key && e.key!==null)return;
    if(started && choice()!=="yes")location.reload();
    else update();
  }
  window.addEventListener("storage",change);
  window.addEventListener("pj-choice",update);
  return ()=>{window.removeEventListener("storage",change);window.removeEventListener("pj-choice",update)};
}
export default function Audience(){
  const saved=useSyncExternalStore(subscribe,choice,()=>null);
  const [editing,setEditing]=useState(false);
  const value=saved;
  function choose(answer:string){
    try{localStorage.setItem(key,answer)}catch{}
    window.dispatchEvent(new Event("pj-choice"));
    setEditing(false);
    if(value==="yes"&&answer==="no"){
      for(const cookie of document.cookie.split(";")){
        const name=cookie.split("=")[0].trim();
        if(/^_ga($|_)/.test(name))for(const domain of ["","; Domain=pickjust.fr"])
          document.cookie=name+"=; Max-Age=0; Path=/"+domain;
      }
      window.location.reload();
    }
  }
  if(value===null)return null;
  return <>
    {value==="yes"&&measurement&&<GoogleVisits/>}
    {value==="yes"&&<Analytics beforeSend={event=>{
      if(choice()!=="yes")return null;
      const url=new URL(event.url,location.origin);
      url.search="";url.hash="";
      return {...event,url:url.href};
    }}/>}
    {value&&!editing?<button className="block mx-auto text-xs text-muted underline p-4" onClick={()=>setEditing(true)}>Mes préférences de mesure d’audience</button>:
    <aside aria-label="Mesure d’audience" className="pj-card mx-auto max-w-xl p-4 mb-5 text-sm fixed bottom-2 inset-x-3 z-50 shadow-xl max-h-[45dvh] overflow-y-auto">
      <p>Autorises-tu PickJust à compter les visites avec Vercel Web Analytics{measurement?" et Google Analytics (cookies de mesure)":""} ? Ce choix est facultatif et modifiable en bas de page. <a className="underline" href="/confidentialite">Confidentialité</a></p>
      <div className="flex gap-3 mt-3">{["no","yes"].map(k=><button key={k} className="flex-1 border rounded-full p-2" onClick={()=>choose(k)}>{k==="yes"?"Accepter":"Refuser"}</button>)}</div>
    </aside>}
  </>;
}
