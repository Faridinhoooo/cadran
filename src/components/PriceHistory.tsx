import {PriceSignal} from "./Market";
// Historique des prix relevés pour une capacité : courbe en escalier (le prix reste identique entre deux relevés)
// et repères « plus bas relevé ». Rien n'est extrapolé : sans relevé, pas de courbe.
import { isStale, MIN_HISTORY_DAYS, stats, type Series } from "@/lib/price-history";
import { dateFr, euros } from "@/lib/format";

const COND = { neuf: "Neuf", reconditionne: "Reconditionné" } as const;

function Chart({ s, label }: { s: Series; label: string }) {
  const st = stats(s);
  const W = 320, H = 90, PAD = 6;
  const t0 = Date.parse(st.since), t1 = Math.max(Date.parse(st.last), t0 + 864e5);
  const lo = st.lowest, hi = st.highest === lo ? lo + 1 : st.highest;
  const x = (d: string) => PAD + ((Date.parse(d) - t0) / (t1 - t0)) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD);
  let d = "";
  s.points.forEach(([date, v], i) => {
    d += i === 0 ? `M${x(date)},${y(v)}` : `H${x(date)}V${y(v)}`;
  });
  d += `H${x(st.last)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-24 mt-2" role="img" aria-label={`${label} : de ${euros(st.lowest)} à ${euros(st.highest)} entre le ${dateFr(st.since)} et le ${dateFr(st.last)}`}>
      <line x1={PAD} x2={W - PAD} y1={y(lo)} y2={y(lo)} className="stroke-line" strokeDasharray="3 4" />
      <path d={d} fill="none" className="stroke-red" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={x(st.last)} cy={y(st.current)} r="4" fill="var(--pj-blue)" />
    </svg>
  );
}

export function PriceHistory({ series, storage }: { series: Partial<Record<"neuf" | "reconditionne", Series>>; storage: string }) {
  const conds = (["neuf", "reconditionne"] as const).filter((c) => series[c]);
  if (!conds.length) return null;
  return (
    <section aria-labelledby="historique" className="mt-12 scroll-mt-24">
      <h2 id="historique" className="display text-2xl sm:text-3xl">Historique des prix <span className="text-red">· {storage}</span></h2>
      <p className="text-sm text-muted mt-1 max-w-3xl">
        Prix le plus bas relevé chaque jour chez les vendeurs suivis par PickJust (frais inclus quand ils sont publiés).
        Entre deux points, le prix n&apos;a pas changé.
      </p>
      <div className="grid md:grid-cols-2 gap-4 mt-4">
        {conds.map((c) => {
          const s = series[c]!;
          const st = stats(s);
          const enough = st.days >= MIN_HISTORY_DAYS;
          const stale = isStale(st.last);
          return (
            <div key={c} className="bg-panel rounded-3xl p-5">
              <p className="text-[11px] uppercase tracking-wider text-muted font-bold">{COND[c]}</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">{euros(st.current)}</p>
              <PriceSignal series={s}/>
              {stale && (
                <p className="text-sm text-warn mt-1">Dernier prix relevé le {dateFr(st.last)} : ce n&apos;est pas un prix actuel.</p>
              )}
              {s.points.length > 1 || st.days > 0 ? <Chart s={s} label={`Prix ${COND[c].toLowerCase()}`} /> : null}
              {enough ? (
                st.atLowest ? (
                  <p className="text-sm mt-2"><span className="text-ok font-semibold">Plus bas prix relevé</span> depuis le {dateFr(st.since)}.</p>
                ) : (
                  <p className="text-sm mt-2">
                    Plus bas relevé : <strong className="tabular-nums">{euros(st.lowest)}</strong> le {dateFr(st.lowestDate)}, soit{" "}
                    {euros(Math.round((st.current - st.lowest) * 100) / 100)} de moins {stale ? "que ce dernier relevé" : "qu'aujourd'hui"}.
                  </p>
                )
              ) : (
                <p className="text-sm text-muted mt-2">
                  Suivi commencé le {dateFr(st.since)}. Le repère « plus bas prix » s&apos;affichera après {MIN_HISTORY_DAYS} jours de relevés.
                </p>
              )}
              <p className="text-xs text-muted mt-1">Dernier relevé le {dateFr(st.last)}.</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
