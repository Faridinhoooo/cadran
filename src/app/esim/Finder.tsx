"use client";

import { IconExternal } from "@/components/Icons";
import { useState } from "react";
import { simbyePrice, travelGB, destinations, searchCountries, filterOffers, type Offer } from "@/lib/esim";
import s from "./travel.module.css";

import Globe from "./Globe";

function Flag({code}:{code:string}){
  return <span aria-hidden="true" className={s.flag} style={{backgroundImage:"url(/esim/"+code+".svg)"}}/>;
}

const price=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const date=new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:"Europe/Paris"});
const presets=["DZ","SA","JP","US","MA","TR","TH"];

export default function Finder({offers,initial="",children}:{offers:Offer[];initial?:string;children?:React.ReactNode}){
  const [query,setQuery]=useState(initial);
  const [daily,setDaily]=useState(0);
  const [trip,setTrip]=useState("7");
  const [expanded,setExpanded]=useState(false);
  const duration=Number(trip);
  const valid=Number.isInteger(duration)&&duration>=1&&duration<=90;
  const estimate=daily && valid ? travelGB(duration,daily) : 0;
  const [open,setOpen]=useState(false);
  const [active,setActive]=useState(0);
  const [budget,setBudget]=useState("");
  const [gb,setGB]=useState("");
  const [days,setDays]=useState("");
  const options=searchCountries(query.trim());
  const selected=options.find(o=>o.name.toLowerCase()===query.trim().toLowerCase() || o.code===query.trim().toUpperCase()) ?? (query.trim() && options.length===1 ? options[0] : undefined);
  const incomplete=!!query.trim()&&!selected;
  const matches=filterOffers(offers,{country:selected?.code??"",maxEUR:Number(budget),minGB:estimate||Number(gb),minDays:estimate?duration:Number(days)});
  const results=estimate&&!expanded?matches.slice(0,3):matches;
  const pick=(name:string)=>{setExpanded(false);setQuery(name);setOpen(false);setActive(0)};
  const reset=()=>{setDaily(0);setTrip("7");pick("");setBudget("");setGB("");setDays("")};
  return <>
    <section className={s.hero}>
      <div><p className={s.kicker}>eSIM · Forfaits internationaux</p>
        <h1>{initial?<>eSIM<br/><span>{initial}</span></>:<>Reste connecté<br/><span>en voyage.</span></>}</h1>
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
              onChange={e=>{setExpanded(false);setQuery(e.target.value);setActive(0);setOpen(true)}}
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
        <label>{estimate?estimate+" Go minimum":"Données minimum"}
          <select hidden={!!estimate} value={gb} disabled={!!estimate} onChange={e=>setGB(e.target.value)}><option value="">Tous volumes</option>{[1,3,5,10,20,50].map(n=><option key={n} value={n}>{n} Go</option>)}<option value="Infinity">Illimitées</option></select>
        </label>
        <label>{estimate?duration+" j minimum":"Validité minimum"}
          <select hidden={!!estimate} value={days} disabled={!!estimate} onChange={e=>setDays(e.target.value)}><option value="">Toute durée</option>{[1,3,7,10,14,15,21,30,60,90].map(n=><option key={n} value={n}>{n} jour{n>1?"s":""}</option>)}</select>
        </label>
      </div>
      <div className={s.presets}>{presets.map(code=>{
        const name=destinations.find(d=>d.code===code)!.name;
        return <button key={code} aria-pressed={selected?.code===code} onClick={()=>pick(selected?.code===code?"":name)}><Flag code={code}/>{name}</button>
      })}
        {(query||gb||days||budget||daily > 0)&&<button onClick={reset}>Réinitialiser</button>}
      </div>
      <details className="mt-5 border-t border-current/15 pt-4">
        <summary className="cursor-pointer font-semibold">Combien de Go prévoir pour mon voyage ?</summary>
        <div className="grid gap-4 sm:grid-cols-2 mt-4">
          <label>Durée en jours
            <input className="block p-3 mt-1 rounded-xl w-full bg-page" type="number" min="1" max="90" value={trip} onChange={e=>{setTrip(e.target.value);setExpanded(false)}}/>
          </label>
          <label>Usage quotidien
            <select className="block p-3 mt-1 rounded-xl w-full bg-page" value={daily} onChange={e=>{setDaily(Number(e.target.value));setExpanded(false)}}>
              <option value="0">Filtres manuels</option>
              <option value="250">Plans et messages · 250 Mo</option>
              <option value="750">Réseaux et photos · 750 Mo</option>
              <option value="2000">Vidéo et partage · 2 Go</option>
            </select>
          </label>
        </div>
        <p className="text-sm mt-3">Estimation indicative, arrondie au Go supérieur. La vidéo et les sauvegardes peuvent augmenter ta consommation.</p>
        {!valid&&<p>Choisis entre 1 et 90 jours.</p>}
      </details>
      {!!estimate&&<p className="mt-4"><b>Environ {estimate} Go pour {duration} j</b> · <button className="underline" onClick={()=>setDaily(0)}>Revenir aux filtres manuels</button></p>}
    </section>
    {selected?.name===initial&&children}
    <div aria-live="polite" className={s.results}>
      {incomplete?<p>{options.length?"Sélectionne un pays dans la liste.":"Aucun pays trouvé. Vérifie le nom de ta destination."}</p>:
      !offers.length?<div className={s.notice}>
        <div aria-hidden="true">i</div><div><h2>{selected?selected.name+" · Tarifs indisponibles":"Tarifs momentanément indisponibles"}</h2>
          <p>Réessaie un peu plus tard pour consulter les tarifs à jour.</p></div>
      </div>:!selected?<div className={s.notice}><div aria-hidden="true"><IconExternal /></div><div>
        <h2>{new Set(offers.flatMap(o=>o.countries)).size} destinations couvertes</h2>
        <p>Choisis un pays pour comparer les forfaits disponibles sur place.</p>
      </div></div>:!results.length?<p>Aucun forfait vérifié pour ces critères. <button onClick={reset}>Effacer les filtres</button></p>:<>
        <h2>{estimate&&!expanded?"Notre sélection · ":""}{results.length} forfait{results.length>1?"s":""} {selected?"· "+selected.name:""} </h2>
        <p>Filtre budget et classement avant remise, du moins cher au plus cher. Le lien ouvre le forfait choisi chez Simbye : vérifie le volume et la durée, puis utilise le code <b>PICKJUST</b> pour obtenir −15 % sur ton eSIM. <a href="#conditions-simbye">Conditions</a></p>
        <p>PickJust peut recevoir une commission via ces liens. Elle ne modifie pas le classement.</p>
        <div className={s.grid}>{results.map(o=><article key={o.provider+":"+o.id}>
          <small>{o.name} · {o.provider}</small>
          <h3 className={s.plan}><b>{o.dataGB==="unlimited"?"Illimité":o.dataGB.toLocaleString("fr-FR")+" Go"}</b><span>{o.days} jour{o.days>1?"s":""}</span></h3>
          {o.provider==="Simbye"?<>
            <strong>{price.format(simbyePrice(o.priceCents)/100)}</strong>
            <p>Avec <b>PICKJUST</b> · au lieu de <s>{price.format(o.priceCents/100)}</s></p>
            <small>Économie estimée de {price.format((o.priceCents-simbyePrice(o.priceCents))/100)}. Saisis le code et vérifie le total chez Simbye.</small>
          </>:<strong>{price.format(o.priceCents/100)}</strong>}
          <details><summary>Destinations couvertes ({o.countries.length})</summary>
            <p>{destinations.filter(d=>o.countries.includes(d.code)).map(d=>d.name).join(", ")}</p></details>
          <p>{o.conditions}</p><small>Tarif relevé le {date.format(new Date(o.checkedAt))}</small>
          {o.promo&&<p>Code <b>{o.promo.code}</b> · {o.promo.terms}</p>}
          <a href={o.url} target="_blank" rel="sponsored noopener noreferrer">Voir l’offre <IconExternal /></a>
        </article>)}</div>
        {!!estimate && matches.length>3 && <button className="underline mt-4" onClick={()=>setExpanded(!expanded)}>{expanded?"Revenir au top 3":"Voir les "+matches.length+" forfaits"}</button>}
      </>}
    </div>
  </>;
}
