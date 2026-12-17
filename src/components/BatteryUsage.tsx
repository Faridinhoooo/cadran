import { elide } from "@/lib/elide";
import type { evidence } from "@/lib/duelEvidence";

const claims: Record<string,{page:string;video:number;stream:number;audio:number}>={
  "apple-iphone-15":{page:"111831",video:20,stream:16,audio:80},
  "apple-iphone-15-pro":{page:"111829",video:23,stream:20,audio:75}
};

function time(m:number){
  const min=m%60;
  return m<60?m+" min":Math.floor(m/60)+" h"+(min?" "+String(min).padStart(2,"0"):"");
}

type Item={id:string;name:string;data:ReturnType<typeof evidence>};
export function BatteryUsage({phones}:{phones:Item[]}){
  const shared=phones.every(p=>p.data.endurance)?"endurance":phones.every(p=>p.data.playback)?"playback":null;
  const tests=phones.map(p=>shared?p.data[shared]:p.data.endurance??p.data.playback);
  if(!tests.some(Boolean) && !phones.some(p=>claims[p.id]))return null;
  const delta=(key:"web"|"video")=>{
    const [a,b]=tests;
    if(!shared || !a || !b || phones.length!==2 || a.source!==b.source)return "";
    const gap=a[key]-b[key];
    const usage=key==="web"?"Sur le Web":shared==="endurance"?"En streaming":"En lecture vidéo hors ligne";
    if(Math.abs(gap)<=Math.max(20,Math.max(a[key],b[key])*.05))return usage+", les durées sont proches.";
    return elide(usage+", le "+phones[gap>0?0:1].name+" tient "+time(Math.abs(gap))+" de plus.");
  };
  return <div className="lg:col-span-2 border-t border-line pt-5 text-sm leading-relaxed">
    <h3 className="font-bold text-lg">Combien de temps tient la batterie ?</h3>
    <p className="mt-1">{shared && phones.length===2 ? [delta("web"),delta("video")].join(" ") : shared?"Ces durées correspondent à un usage continu.":"Sans test commun, on ne peut pas comparer les durées directement."}</p>
    <div className={"grid gap-4 mt-4 "+(phones.length===3?"sm:grid-cols-3":"sm:grid-cols-2")}>
      {phones.map(({id,name},i)=>{
        const test=tests[i], claim=claims[id];
        return <div key={id+i}>
          <strong>{name}</strong>
          {test?<><p>Web <b>{time(test.web)}</b> · {test===phones[i].data.endurance?"Streaming":"Vidéo hors ligne"} <b>{time(test.video)}</b></p>
            <a className="underline text-muted" href={test.url}>Test {test.source} · {test.date}</a></>:<p>Pas de mesure indépendante disponible ici.</p>}
          {claim && <p className="mt-2 text-muted"><a className="underline" href={"https://support.apple.com/fr-fr/"+claim.page}>Apple</a> annonce jusqu’à {claim.video} h en lecture vidéo, {claim.stream} h en streaming et {claim.audio} h en audio.</p>}
        </div>;
      })}
    </div>
    {phones.some(p=>claims[p.id]) && <p className="text-muted mt-3">Apple et les laboratoires utilisent des réglages et des contenus différents. Leurs chiffres ne sont pas directement comparables.</p>}
  </div>;
}
