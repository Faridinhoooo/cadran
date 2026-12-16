"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
const KEY="pickjust-favoris-1";
const event="pj-favorites";
type Saved=Record<string,string>;
function read():Saved{
  try{const data=JSON.parse(localStorage.getItem(KEY)||"{}");return Object.fromEntries(Object.entries(data).filter(([id,n])=>/^[a-z0-9-]+$/.test(id)&&typeof n==="string")) as Saved}catch{return {}}
}
export function useSaved(){
  const [values,set]=useState<Saved>({});
  useEffect(()=>{const refresh=()=>set(read());refresh();window.addEventListener(event,refresh);window.addEventListener("storage",refresh);return()=>{window.removeEventListener(event,refresh);window.removeEventListener("storage",refresh)}},[]);
  return values;
}
export function Favorite({id,name,compact=false}:{id:string;name:string;compact?:boolean}){
  const on=!!useSaved()[id];
  const [error,setError]=useState(false);
  function toggle(){
    const values=read();
    if(values[id])delete values[id];else values[id]=name;
    try{
      localStorage.setItem(KEY,JSON.stringify(values));
      window.dispatchEvent(new CustomEvent(event,{detail:{name,added:!!values[id]}}));
      setError(false);
    }catch{setError(true)}
  }
  const label=(on?"Retirer des favoris · ":"Ajouter aux favoris · ")+name;
  return <><button type="button" className={"pj-fav "+(compact?"mini":"")} onClick={toggle} aria-pressed={on} aria-label={label} title={label}>
    <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill={on?"currentColor":"none"} stroke="currentColor" strokeWidth="1.8"><path d="M12 21 3.8 13C-2 6.7 6.4.2 12 6.4 17.6.2 26 6.7 20.2 13Z"/></svg>
    {!compact&&(on?"Dans mes favoris":"Ajouter aux favoris")}</button>{error&&<span role="alert">Stockage indisponible</span>}</>
}
export function Favorites(){
 const items=Object.entries(useSaved());
 return <details className="pj-saved"><summary>Mes favoris ({items.length})</summary>
 <p className="text-sm text-muted my-3">{items.length?"Enregistrés dans ce navigateur.":"Utilise le cœur sur une fiche pour la retrouver ici, sans compte."}</p>
 <div className="flex flex-wrap gap-3">{items.map(([id,n])=><div key={id} className="flex items-center gap-2 pl-4 rounded-full border border-line"><Link href={"/telephone/"+id}>{n}</Link><Favorite id={id} name={n} compact/></div>)}</div></details>
}
type Model={id:string;name:string};
export function CurrentPhone({options,target}:{options:Model[];target?:string}){
 const [id,set]=useState("");
 const items=options.filter(m=>m.id!==target);
 return <form className="pj-current" action="/comparer" method="get">
 <label><span>Ton téléphone actuel</span>
 <select required value={id} onChange={e=>set(e.target.value)}><option value="">Choisir un modèle du catalogue</option>{items.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <input type="hidden" name="current" value={id}/>
 {!target&&<label><span>Le modèle qui t’intéresse</span><select required name="second" key={id} defaultValue=""><option value="">Choisir un modèle</option>{items.filter(m=>m.id!==id).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
 <input type="hidden" name="ids" value={target?id+","+target:id}/>
 <button className="btn btn-ghost" disabled={!id}>Comparer avec le mien</button></form>
}
