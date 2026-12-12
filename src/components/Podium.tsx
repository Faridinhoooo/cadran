import type { ReactNode } from "react";
import { Favorite } from "@/components/StudioControls";

export function Podium({ count, children }: { count: number; children: ReactNode }) {
  return <ol className={`grid gap-5 items-stretch ${count === 3 ? "lg:grid-cols-[1fr_1.22fr_1fr]" : count === 2 ? "lg:grid-cols-[1.15fr_1fr]" : "max-w-xl"}`}>{children}</ol>;
}

export function PodiumCard({ count, index, model, children }: {
  count: number; index: number; model: { id: string; name: string; brand_id: string }; children: ReactNode;
}) {
  const first = index === 0;
  const order = count === 3 ? (first ? "lg:order-2" : index === 1 ? "lg:order-1 lg:mt-12" : "lg:order-3 lg:mt-12") : first ? "" : "lg:mt-12";
  return (
    <li data-brand={model.brand_id} className={`pj-pick relative rounded-3xl border flex flex-col ${order} ${first ? "pj-best" : ""}`}>
      <div className={`flex flex-col gap-4 h-full min-w-0 ${first ? "p-5 sm:p-6" : "p-5"}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="pj-rank">{first ? <><span aria-hidden>★</span>Notre meilleur choix</> : <>Top <span>{index + 1}</span></>}</p>
          <Favorite compact id={model.id} name={model.name} />
        </div>
        {children}
      </div>
    </li>
  );
}
