"use client";

import { useState } from "react";
import { destinations, searchCountries, filterOffers, type Offer } from "@/lib/esim";
import s from "./travel.module.css";

import Globe from "./Globe";

function Flag({code}:{code:string}){
  return <span aria-hidden="true" className={s.flag} style={{backgroundImage:"url(/esim/"+code+".svg)"}}/>;
}

const price=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const date=new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:"Europe/Paris"});
const presets=["JP","US","MA","TR","TH"];

export default function Finder({offers}:{offers:Offer[]}){
  const [query,setQuery]=useState("");
  const [open,setOpen]=useState(false);
  const [active,setActive]=useState(0);
  const [budget,setBudget]=useState("");
  const [gb,setGB]=useState("");
  const [days,setDays]=useState("");
  const options=searchCountries(query.trim());
  const selected=options.find(o=>o.name.toLowerCase()===query.trim().toLowerCase() || o.code===query.trim().toUpperCase()) ?? (query.trim() && options.length===1 ? options[0] : undefined);
  const incomplete=!!query.trim()&&!selected;
  const results=filterOffers(offers,{country:selected?.code??"",maxEUR:Number(budget),minGB:Number(gb),minDays:Number(days)});
  const pick=(name:string)=>{setQuery(name);setOpen(false);setActive(0)};
  const reset=()=>{pick("");setBudget("");setGB("");setDays("")};
  return <>
    <section className={s.hero}>
      <div><p className={s.kicker}>eSIM · Forfaits internationaux</p>
        <h1>Reste connecté<br/><span>en voyage.</span></h1>
        <p>Choisis ta destination et les données dont tu as besoin pour ton séjour.</p>
      </div>
      <Globe code={selected?.code}/>
    </section>

    <section aria-label="Recherche de forfaits" className={s.finder}>
      <div className={s.filters}>
        <div className={s.country} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
          <label htmlFor="esim-country">Destination</label>
          <div className={s.input}>
            {selected?<Flag code={selected.code}/>:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>}
            <input id="esim-country" type="text" role="combobox" autoComplete="off" placeholder="Où pars-tu ?" value={query} aria-autocomplete="list" aria-expanded={open} aria-controls="countries"
              aria-activedescendant={open&&options[active]?"opt-"+options[active].code:undefined}
              onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
              onChange={e=>{setQuery(e.target.value);setActive(0);setOpen(true)}}
              onKeyDown={e=>{
                if(e.key==="Escape"){setOpen(false);return}
                if(e.key==="Enter"&&open&&options[active]){e.preventDefault();pick(options[active].name)}
                if(["ArrowDown","ArrowUp"].includes(e.key)&&options.length){
                  e.preventDefault();setOpen(true);
                  const index=open?(active+(e.key==="ArrowDown"?1:-1)+options.length)%options.length:0;
                  setActive(index);
                  requestAnimationFrame(()=>document.getElementById("opt-"+options[index].code)?.scrollIntoView({block:"nearest"}));
                }
              }}/>
            {query&&<button aria-label="Effacer la destination" onClick={()=>pick("")}>×</button>}
          </div>
          {open&&<ul className={s.options} id="countries" role="listbox" aria-label="Pays">
            {options.map(({code,name},i)=><li key={code} role="option" aria-selected={i===active} id={"opt-"+code} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(name)}><Flag code={code}/>{name}</li>)}
            {!options.length&&<li role="presentation">Aucun pays trouvé</li>}
          </ul>}
        </div>
        <label>Budget maximal
          <span className={s.input}><input type="number" placeholder="Sans limite" min="0" step="0.01" inputMode="decimal" value={budget} onChange={e=>setBudget(Number(e.target.value)<0?"":e.target.value)}/>€</span>
        </label>
        <label>Données minimum
          <select value={gb} onChange={e=>setGB(e.target.value)}><option value="">Tous volumes</option>{[1,3,5,10,20,50].map(n=><option key={n} value={n}>{n} Go</option>)}<option value="Infinity">Illimitées</option></select>
        </label>
        <label>Validité minimum
          <select value={days} onChange={e=>setDays(e.target.value)}><option value="">Toute durée</option>{[1,3,7,10,14,15,21,30,60,90].map(n=><option key={n} value={n}>{n} jour{n>1?"s":""}</option>)}</select>
        </label>
      </div>
      <div className={s.presets}>{presets.map(code=>{
        const name=destinations.find(d=>d.code===code)!.name;
        return <button key={code} aria-pressed={selected?.code===code} onClick={()=>pick(selected?.code===code?"":name)}><Flag code={code}/>{name}</button>
      })}
        {(query||gb||days||budget)&&<button onClick={reset}>Réinitialiser</button>}
      </div>
    </section>
    <div aria-live="polite" className={s.results}>
      {incomplete?<p>{options.length?"Sélectionne un pays dans la liste.":"Aucun pays trouvé. Vérifie le nom de ta destination."}</p>:
      !offers.length?<div className={s.notice}>
        <div aria-hidden="true">i</div><div><h2>{selected?selected.name+" · Tarifs indisponibles":"Tarifs momentanément indisponibles"}</h2>
          <p>Réessaie un peu plus tard pour consulter les tarifs à jour.</p></div>
      </div>:!selected?<div className={s.notice}><div aria-hidden="true">↗</div><div>
        <h2>{new Set(offers.flatMap(o=>o.countries)).size} destinations couvertes</h2>
        <p>Choisis un pays pour comparer les forfaits disponibles sur place.</p>
      </div></div>:!results.length?<p>Aucun forfait vérifié pour ces critères. <button onClick={reset}>Effacer les filtres</button></p>:<>
        <h2>{results.length} forfait{results.length>1?"s":""} {selected?"· "+selected.name:""} </h2>
        <p>Prix avant remise, du moins cher au plus cher. Chez Simbye, sélectionne le volume et la durée indiqués, puis utilise le code <b>PICKJUST</b> pour obtenir −15 % sur ton eSIM. <a href="#conditions-simbye">Conditions</a></p>
        <p>PickJust peut recevoir une commission via ces liens. Elle ne modifie pas le classement.</p>
        <div className={s.grid}>{results.map(o=><article key={o.provider+":"+o.id}>
          <small>{o.provider}</small><h3>{o.name}</h3>
          <p>{o.dataGB==="unlimited"?"Données illimitées":o.dataGB.toLocaleString("fr-FR")+" Go"} · {o.days} jour{o.days>1?"s":""}</p>
          <details><summary>Destinations couvertes ({o.countries.length})</summary>
            <p>{destinations.filter(d=>o.countries.includes(d.code)).map(d=>d.name).join(", ")}</p></details>
          <strong>{price.format(o.priceCents/100)}</strong>
          <p>{o.conditions}</p><small>Tarif relevé le {date.format(new Date(o.checkedAt))}</small>
          {o.promo&&<p>Code <b>{o.promo.code}</b> · {o.promo.terms}</p>}
          <a href={o.url} target="_blank" rel="sponsored noopener noreferrer">Voir l’offre ↗</a>
        </article>)}</div>
      </>}
    </div>
  </>;
}
