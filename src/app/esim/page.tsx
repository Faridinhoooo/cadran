import { IconNext } from "@/components/Icons";
import { travelGuides } from "@/lib/travel-guides";
import Link from "next/link";
import Voucher from "./Voucher";
import type { Metadata } from "next";
import catalog from "../../../data/sources/esim.json";
import { publishable, type Provider } from "@/lib/esim";
import Finder from "./Finder";
import s from "./travel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title:"eSIM de voyage et forfaits internationaux",
  description:"Prépare ta connexion à l’étranger selon ta destination, ton budget et la durée de ton séjour.",
  alternates:{ canonical:"/esim" },
};

import Compatibility from "./Compatibility";
import { esimDevices } from "@/lib/queries";

const benefits=[
  ["M5 3h10l4 4v14H5z M9 11h6v6H9z","Garde ta carte SIM","Une eSIM s’installe directement sur un téléphone compatible. Tu peux laisser ta carte physique en place."],
  ["M12 3v18M3 12h18 M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0","Prépare ton arrivée","Télécharge le profil en Wi-Fi avant le départ si le fournisseur le permet. Vérifie quand la validité commence."],
  ["M3 6h18v13H3z M4 10h16 M7 15h3","Choisis ton budget","Adapte le volume de données à ton séjour. Vérifie aussi si le forfait inclut les appels et les SMS."],
];

import { simbyeProviders } from "@/lib/simbye-server";

export default async function EsimPage({searchParams}:{searchParams:Promise<{pays?:string}>}){
  const {pays}=await searchParams;
  const guide=travelGuides.find(g=>g.slug===pays);
  const phones=esimDevices();
  const offers=publishable([...(catalog.providers as Provider[]),...await simbyeProviders()],Date.now());
  return <div className={s.page}>
    <Finder offers={offers} initial={guide?.name}>
    {guide&&<details className="pj-card p-5 space-y-3 my-5">
      <summary className="cursor-pointer font-semibold">Conseils · {guide.title}</summary><p>{guide.text}</p><p>{guide.tip}</p>
      <p>Avant d’installer ton eSIM, vérifie si sa validité débute à l’installation ou à la première connexion au réseau local.</p>
    </details>}
    </Finder>
    <nav aria-label="Guides de voyage" className="flex flex-wrap gap-3 my-6 items-center"><b>Guides eSIM</b>{travelGuides.map(g=><Link className="pj-card px-4 py-2 hover:underline" key={g.slug} href={"/esim/"+g.slug}>{g.name} <IconNext /></Link>)}</nav>
    <Voucher/>
    <Compatibility phones={phones}/>
    <section className={s.about}>
      <h2>Pourquoi choisir une eSIM ?</h2>
      <div className={s.grid}>{benefits.map(([path,title,body])=><article key={title}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
        <h3>{title}</h3><p>{body}</p>
      </article>)}</div>
      <details><summary>Comment éviter les frais sur ma ligne habituelle ?</summary>
        <p>Sélectionne ton eSIM de voyage pour les données mobiles. Désactive l’itinérance des données sur ta ligne habituelle et le basculement automatique entre les lignes. Les appels et SMS de ta ligne habituelle restent soumis aux tarifs de ton opérateur.</p>
      </details>
    </section>
    <small className={s.credits}>Globe · Natural Earth via <a href="/esim/world-atlas.txt">World Atlas</a> · <a href="/esim/flag-icons.txt">Flag Icons</a> · <a href="/esim/centres.json">Coordonnées</a> adaptées de <a href="https://github.com/mledoze/countries">World Countries</a> sous <a href="/esim/world-countries.txt">ODbL</a></small>
  </div>;
}
