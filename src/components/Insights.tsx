// Blocs d'aide à la décision de la fiche : verdict, durée de suivi logiciel, alternatives.
import { IconCheck, IconCross, IconNext } from "@/components/Icons";
import Link from "next/link";
import type { Alternative, Verdict } from "@/lib/insights";
import { untilPhrase, type Deadline } from "@/lib/support";
import { euros } from "@/lib/format";
import { duelSlug } from "@/lib/insights";
import type { MediaRow } from "@/lib/queries";
import { Thumb } from "@/components/ui";

export function VerdictBox({ v }: { v: Verdict }) {
  return (
    <section aria-labelledby="verdict" className="mt-5 rounded-3xl border border-line bg-panel p-5">
      <h2 id="verdict" className="text-[11px] uppercase tracking-wider text-muted font-bold">L&apos;avis PickJust en une phrase</h2>
      <p className="mt-1.5 text-lg font-bold leading-snug">{v.headline}</p>
      <div className="grid sm:grid-cols-2 gap-4 mt-4 text-sm">
        {v.buyIf.length > 0 && (
          <div>
            <p className="font-semibold text-ok">Achète-le si…</p>
            <ul className="mt-1.5 space-y-1.5">{v.buyIf.map((x) => <li key={x} className="flex gap-2"><span className="text-ok"><IconCheck /></span><span>{x}</span></li>)}</ul>
          </div>
        )}
        {v.avoidIf.length > 0 && (
          <div>
            <p className="font-semibold text-warn">Évite-le si…</p>
            <ul className="mt-1.5 space-y-1.5">{v.avoidIf.map((x) => <li key={x} className="flex gap-2"><span className="text-warn"><IconCross /></span><span>{x}</span></li>)}</ul>
          </div>
        )}
      </div>
      <p className="text-xs text-muted mt-3">
        Généré à partir des caractéristiques sourcées, des dates de suivi publiées et des tests de la presse (deux tests concordants minimum).
        Une donnée inconnue n&apos;est jamais comptée. <Link href="/classement" className="underline">Notre méthode</Link>
      </p>
    </section>
  );
}

/**
 * Durée de vie logicielle : barre de la sortie à la fin des correctifs de sécurité, avec la date du jour.
 * Affichée seulement si la sortie et l'échéance sont connues ; sinon une phrase dit ce qui est publié.
 */
export function SupportTimeline({ release, sec, today }: { release: string | null; sec: Deadline; today: Date }) {
  const known = release && sec.end && (sec.state === "en_cours" || sec.state === "dernier_jour" || sec.state === "periode_terminee" || sec.state === "support_termine");
  let body: React.ReactNode;
  if (known) {
    const t0 = Date.parse(release!), t1 = Date.parse(sec.end!), now = today.getTime();
    const pct = Math.max(0, Math.min(100, Math.round(((now - t0) / (t1 - t0)) * 100)));
    const ended = sec.state === "periode_terminee" || sec.state === "support_termine";
    body = (
      <>
        <p className="mt-1 text-lg font-bold">
          {ended ? "Période de correctifs terminée" : `Encore ${sec.remainingLabel}`}
          <span className="text-sm text-muted font-normal"> · correctifs {untilPhrase(sec)}</span>
        </p>
        <div className="relative h-2.5 bg-panel-2 rounded-full overflow-hidden mt-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100 - pct} aria-label="Part du suivi de sécurité restante">
          <div className={`absolute inset-y-0 left-0 ${ended ? "bg-warn" : "bg-ok"}`} style={{ width: `${100 - pct}%`, left: `${pct}%` }} />
          <div className="absolute inset-y-0 left-0 bg-line" style={{ width: `${pct}%` }} />
        </div>
        <p className="flex justify-between text-[11px] text-muted mt-1 tabular-nums">
          <span>Sortie {new Date(t0).getUTCFullYear()}</span>
          <span>Aujourd&apos;hui : {pct} % écoulé</span>
          <span>Fin {new Date(t1).getUTCFullYear()}</span>
        </p>
      </>
    );
  } else if (sec.announcedYears) {
    body = <p className="mt-1 font-semibold">{String(sec.announcedYears).replace(".", ",")} ans de correctifs annoncés <span className="text-sm text-muted font-normal">· date de départ non publiée</span></p>;
  } else {
    body = <p className="mt-1 font-semibold">Aucune durée de mises à jour publiée par le fabricant</p>;
  }
  return (
    <div className="mt-5 rounded-3xl bg-panel p-4 sm:p-5">
      <p className="text-[11px] uppercase tracking-wider text-muted font-bold">Mises à jour de sécurité garanties</p>
      {body}
    </div>
  );
}

export function Alternatives({ id, items, thumbs }: { id: string; items: Alternative[]; thumbs: Map<string, MediaRow> }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="alternatives" className="mt-12">
      <h2 id="alternatives" className="display text-2xl sm:text-3xl">Et si tu regardais aussi…</h2>
      <p className="text-sm text-muted mt-1">Comparaisons sur le plus bas prix relevé et le niveau de la puce, même système d&apos;exploitation.</p>
      <ul className="grid gap-4 mt-4 md:grid-cols-3">
        {items.map((a) => {
          const t = thumbs.get(a.model.id);
          return (
            <li key={a.kind} className="bg-panel rounded-3xl p-5 flex flex-col">
              <p className="text-[11px] uppercase tracking-wider text-red font-bold">{a.title}</p>
              <div className="flex items-center gap-3 mt-2">
                <Thumb media={t ?? null} alt="" brandId={a.model.id.split("-")[0]} seed={a.model.id} form={a.model.form_factor} size={56} />
                <Link href={`/telephone/${a.model.id}`} className="font-extrabold text-lg leading-tight hover:text-red">{a.model.name}</Link>
              </div>
              {a.model.price !== null && <p className="text-sm mt-1 tabular-nums">Dès {euros(a.model.price)}</p>}
              <p className="text-sm mt-2 text-text/85">{a.reason}</p>
              <Link href={`/duel/${duelSlug(id, a.model.id)}`} className="mt-auto pt-3 text-sm underline underline-offset-2 hover:text-red">Comparer les deux <IconNext /></Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
