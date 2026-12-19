import type { ReactNode } from "react";
import { Favorite } from "@/components/StudioControls";
import { RANK_TEXT, rankLabel } from "@/lib/podium-label";

/** unranked : pistes sans classement (aucun prix vérifié, ou données insuffisantes) — liste simple, colonnes égales. */
export function Podium({ count, children, unranked = false }: { count: number; children: ReactNode; unranked?: boolean }) {
  if (unranked) return <ul className={`grid gap-5 items-stretch ${count >= 3 ? "lg:grid-cols-3" : count === 2 ? "lg:grid-cols-2" : "max-w-xl"}`}>{children}</ul>;
  return <ol className={`grid gap-5 items-stretch ${count === 3 ? "lg:grid-cols-[1fr_1.22fr_1fr]" : count === 2 ? "lg:grid-cols-[1.15fr_1fr]" : "max-w-xl"}`}>{children}</ol>;
}

export function PodiumCard({ count, index, model, children, unranked = false }: {
  count: number; index: number; model: { id: string; name: string; brand_id: string }; children: ReactNode; unranked?: boolean;
}) {
  const label = rankLabel(index, unranked);
  const first = label.kind === "meilleur";
  const order = unranked ? "" : count === 3 ? (first ? "lg:order-2" : index === 1 ? "lg:order-1 lg:mt-12" : "lg:order-3 lg:mt-12") : first ? "" : "lg:mt-12";
  return (
    <li data-brand={model.brand_id} className={`pj-pick relative rounded-3xl border flex flex-col ${order} ${first ? "pj-best" : ""}`}>
      <div className={`flex flex-col gap-4 h-full min-w-0 ${first ? "p-5 sm:p-6" : "p-5"}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="pj-rank">{label.kind === "top" ? <>{RANK_TEXT.top} <span>{label.n}</span></> : RANK_TEXT[label.kind]}</p>
          <Favorite compact id={model.id} name={model.name} />
        </div>
        {children}
      </div>
    </li>
  );
}
