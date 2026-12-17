import type { DuelPhone } from "@/lib/duelSummary";
import { verdictLabel } from "@/lib/reviews";
import { VideoDetails } from "./VideoDetails";

export function CameraTests({phone,aspect}:{phone:DuelPhone;aspect:"photo"|"video"|"colors"}) {
  const data=phone.evidence;
  const colors=aspect==="colors";
  const review=aspect==="colors"?undefined:phone.reviews[aspect];
  const scores=data?.scores;
  const notes=colors?data?.colors:[...(data?.notes.filter(n=>n.aspect===aspect)??[]),...(aspect==="photo"?data?.observations??[]:[])];
  const limits=data?.limits?.filter(f=>f.aspect===aspect)??[];
  const individual=data?.individual.find(n=>n.aspect===aspect);
  return <div className="min-w-0 space-y-3 text-sm leading-relaxed">
    <h3 className="font-bold text-base">{phone.name}</h3>
    {review && <p>{verdictLabel(review.verdict)} · {review.count} tests<br/>
      {review.sources.map(s=><a key={s.url} className="underline mr-2" href={s.url}>{s.source}</a>)}</p>}
    {!review && individual && !notes?.some(n=>n.url===individual.url) && <a className="block underline" href={individual.url}>{individual.text}</a>}
    {aspect==="photo" && (data?.mainPhoto || scores) && <p>
      <a href={data?.benchmarks?.url??"https://www.phonearena.com/phones/benchmarks/camera"} className="underline">Indices photo PhoneArena · 17/12/2026</a>
      {data?.mainPhoto && <><br/>Objectif principal · {data.mainPhoto}</>}
      {scores && <><br/>Ultra grand-angle · {scores[2]}<br/>Zoom · {scores[3]}</>}
    </p>}
    {aspect==="video"?<VideoDetails data={data}/>:notes?.map(n=><p key={n.url+n.text}>{n.text}<br/><a className="underline text-muted" href={n.url}>{n.source} · {n.date}</a></p>)}
    {limits.length>0 && <div><h4 className="font-semibold">Limites relevées en test</h4>
      {limits.map(f=><p className="mt-1" key={f.texte}>{f.texte} · {f.sources.map(s=><a className="underline mr-2" key={s.url} href={s.url}>{s.source}</a>)}</p>)}</div>}
    {aspect!=="video" && !notes?.length && !limits.length && !review && !individual && (colors || (!scores && !data?.mainPhoto)) &&
      <p className="text-muted">{colors?"Couleurs entre objectifs non vérifiées.":"Pas encore de test photo pour cette version."}</p>}
  </div>;
}
