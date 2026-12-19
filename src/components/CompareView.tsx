import { IconBack } from "@/components/Icons";
import { evidence } from "@/lib/duelEvidence";
import { Duel } from "./Duel";
import { auditFor, pressReviewsFor } from "@/lib/queries";
import {CurrentPhone} from "@/components/StudioControls";
import {allModels} from "@/lib/queries";
import type { ReactNode } from "react";
import Link from "next/link";
import { configsFor, getBrand, getModel, mediaFor, specsFor, specMap, displaySupportFor, datedFor } from "@/lib/queries";
import { DATED_LABELS } from "@/lib/dated-prices";
import { CONDITION_LABELS, OFFER_MAX_AGE_DAYS, PRIORITY_LABELS, isFresh, offerTotal } from "@/lib/engine";
import { parseAnswers, toParams } from "@/lib/answers";
import { priceStatus, priceText } from "@/lib/price";
import { NR, dateFr, euros, releaseLabel, storageLabel } from "@/lib/format";
import { securityDeadline, securityHeadline, upgradesDeadline } from "@/lib/support";
import { PhoneVisual } from "@/components/PhoneVisual";
import { cardVisual } from "@/lib/visual";
import { BatteryUsage } from "./BatteryUsage";
import { radarValues } from "@/lib/radar";
import { Radar, type RadarAxis } from "@/components/Radar";
import { DiffTable, type DiffRow } from "@/components/DiffTable";


import { comparisonSpecs, networkValue } from "@/lib/comparisonSpecs";
import { elide } from "@/lib/elide";

/** Ligne du tableau quand aucune offre n'est récente : dernier relevé daté avec sa date et l'avertissement, sinon « Aucune offre récente ». */
const datedLine = (d: ReturnType<typeof datedFor>) => (d ? `${DATED_LABELS.lastSeen(dateFr(d.observedAt), euros(d.amount))} · ${DATED_LABELS.verify}` : "Aucune offre récente");

/** Couleur de chaque modèle comparé (en-tête, radar, tableau). */
export const COMPARE_COLORS = ["var(--cmp-violet)", "#4f8cff", "#ff5fd2"];

const toNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
/** Axes du radar : caractéristique, sens (plus haut = mieux ?), libellé, mise en forme. */
const AXES: { key: string; up: boolean; label: string; fmt: (v: number) => string; best: string }[] = [
  { key: "chip_score", up: true, label: "Puissance", fmt: (v) => `indice ${v}/100`, best: "Processeur le plus puissant" },
  { key: "battery_mah", up: true, label: "Capacité", fmt: (v) => `${v.toLocaleString("fr-FR")} mAh`, best: "Plus grande batterie" },
  { key: "charge_w", up: true, label: "Charge", fmt: (v) => `${v} W`, best: "Puissance de charge maximale la plus élevée" },
  { key: "refresh_hz", up: true, label: "Fluidité écran", fmt: (v) => `${v} Hz`, best: "Écran le plus fluide" },
  { key: "ram_gb", up: true, label: "Mémoire", fmt: (v) => `${v} Go de RAM`, best: "Plus de mémoire vive" },
  { key: "weight_g", up: false, label: "Légèreté", fmt: (v) => `${v} g`, best: "Le plus léger" },
];

/** Tableau comparatif (page /comparer et pages de duel /duel/a-vs-b). */
export function CompareView({ sp, heading = "Comparer", intro }: { sp: Record<string, string | string[] | undefined>; heading?: string; intro?: ReactNode }) {
  const ids = [(Array.isArray(sp.ids) ? sp.ids[0] : sp.ids),typeof sp.second==="string"?sp.second:null].filter(Boolean).join(",");
  const today = new Date();
  // Contexte des résultats (budget, priorité, état…) : transmis par « Comparer mes choix », absent depuis le catalogue.
  const answers = sp.budget ? parseAnswers(sp) : null;
  const wanted = ids.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3).map((s) => {
    const [id, go, cond] = s.split(":");
    return { id, go: go ? Number(go) : null, cond: cond === "neuf" || cond === "reconditionne" ? cond : null };
  });
  const items = wanted.map(({ id, go, cond }) => {
    const m = getModel(id);
    if (!m) return null;
    const configs = configsFor(id);
    const sel = configs.find((c) => c.storage_gb === go) ?? configs.find((c) => c.offers.some((o) => isFresh(o, today))) ?? configs[0] ?? null;
    // Meilleure offre récente : une offre frais inclus passe devant une offre hors frais, puis la moins chère.
    const best = (c: string) => sel?.offers.filter((o) => o.condition === c && isFresh(o, today))
      .sort((a, b) => Number(offerTotal(a) === null) - Number(offerTotal(b) === null) || priceStatus(a).amount - priceStatus(b).amount)[0] ?? null;
    const neuf = best("neuf"), reco = best("reconditionne");
    // Offre de référence : celle de l'état recommandé, sinon la moins chère des deux.
    const ref = cond === "neuf" ? neuf : cond === "reconditionne" ? reco
      : [neuf, reco].filter((o): o is NonNullable<typeof o> => !!o).sort((x, y) => priceStatus(x).amount - priceStatus(y).amount)[0] ?? null;
    // Sans offre récente : dernier relevé admissible (3 à 30 jours, total connu), même date et même avertissement que la fiche.
    const dated = !ref && sel ? (cond ? datedFor(sel.id, cond as "neuf" | "reconditionne", today) : (datedFor(sel.id, "neuf", today) ?? datedFor(sel.id, "reconditionne", today))) : null;
    const fields = specsFor(id);
    return { m, configs, sel, cond, specs: specMap(fields), measured: specMap(fields,"mesure"), support: displaySupportFor(id), thumb: mediaFor(id)[0] ?? null, brand: getBrand(m.brand_id), neuf, reco, ref, dated };
  }).filter((x): x is NonNullable<typeof x> => !!x);

  const context = answers ? toParams(answers).toString() : "";
  const backToResults = answers ? `/resultats?${context}` : null;

  if (items.length < 2) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <h1 className="display text-4xl sm:text-6xl">{heading}</h1>
        <CurrentPhone options={allModels().map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,"fr"))}/>
        <p className="text-muted mt-4">Choisis deux ou trois téléphones dans le catalogue avec le bouton « + Comparer », puis reviens ici.</p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Link href="/catalogue" className="btn btn-primary">Ouvrir le catalogue</Link>
          {backToResults && <Link href={backToResults} className="btn btn-ghost"><IconBack /> Retour à mes résultats</Link>}
        </div>
      </div>
    );
  }

  const key = (it: (typeof items)[number], go?: number) => [it.m.id, go ?? it.sel?.storage_gb, it.cond].filter((x) => x !== undefined && x !== null).join(":");
  const param = (override: { id: string; go: number }) =>
    items.map((it) => (it.m.id === override.id ? key(it, override.go) : key(it))).join(",");
  const href = (q: string) => `/comparer?ids=${q}${typeof sp.current==="string" ? "&current="+encodeURIComponent(sp.current) : ""}${context ? `&${context}` : ""}`;
  const ficheHref = (it: (typeof items)[number]) =>
    `/telephone/${it.m.id}?${new URLSearchParams({ ...(it.sel ? { go: String(it.sel.storage_gb) } : {}), ...(it.cond ? { etat: it.cond } : {}) })}`;
  const budget = answers?.budget ?? null;

  const priceRows: DiffRow[] = [
    ...(answers ? [{ group: "Prix", label: `Offre recommandée (budget ${euros(answers.budget)})`, values: items.map((i) => (i.ref ? `${priceText(i.ref, budget)} · ${CONDITION_LABELS[i.ref.condition]} · ${i.ref.seller}` : datedLine(i.dated))) }] : []),
    { group: "Prix", label: "Neuf", values: items.map((i) => (i.neuf ? `${priceText(i.neuf)} · ${i.neuf.seller}` : datedLine(i.dated?.condition === "neuf" ? i.dated : null))) },
    { group: "Prix", label: "Reconditionné", values: items.map((i) => (i.reco ? `${priceText(i.reco)} · ${i.reco.seller}` : datedLine(i.dated?.condition === "reconditionne" ? i.dated : null))) },
  ];
  const followRows: DiffRow[] = [
    { group: "Suivi logiciel", label: "Correctifs de sécurité", values: items.map((i) => securityHeadline(securityDeadline(i.support, today))) },
    { group: "Suivi logiciel", label: "Nouvelles versions du système", values: items.map((i) => {
      const u = upgradesDeadline(i.support, today);
      return u.state === "en_cours" ? `Jusqu'${u.precision === "mois" ? "en" : "au"} ${u.dateLabel}` : u.state === "inconnue" ? "Fin non annoncée" : "Terminées";
    }) },
    { group: "Suivi logiciel", label: "Sortie", values: items.map((i) => { const r = releaseLabel(i.m); return r.note ? `${r.date} (mondiale)` : r.date; }) },
    { group: "Suivi logiciel", label: "Origine de la marque", values: items.map((i) => i.brand?.origin_country ?? NR) },
  ];
  const specRows = comparisonSpecs(items.map(i=>({
    ...i.specs,
    five_g:networkValue(i.specs.five_g, i.specs.five_g==null ? auditFor(i.m.id) : undefined),
    ram_gb:i.sel?.ram_gb ?? i.specs.ram_gb,
    storage:i.sel?.storage_gb ? [i.sel.storage_gb] : i.configs.map(c=>c.storage_gb),
  })));
  const rows = [...specRows, ...followRows, ...priceRows];

  // Valeurs numériques connues de chaque modèle, pour le radar, les points forts et les meilleures valeurs du tableau.
  const valueOf = (i: (typeof items)[number], key: string) => key === "ram_gb" ? toNum(i.sel?.ram_gb) ?? toNum(i.specs.ram_gb) : toNum(i.specs[key]);
  const known = AXES.map((a) => ({ a, vals: items.map((i) => valueOf(i, a.key)) })).filter((x) => x.vals.every((v) => v !== null)) as { a: (typeof AXES)[number]; vals: number[] }[];
  const radar: RadarAxis[] = known.map(({ a, vals }) => ({ label: a.label, values: radarValues(vals,a.up), details: vals.map(a.fmt) }));
  const winners = (vals: (number | null)[], up: boolean) => {
    const ok = vals.filter((v): v is number => v !== null);
    if (ok.length < 2 || new Set(ok).size === 1) return vals.map(() => false);
    const best = up ? Math.max(...ok) : Math.min(...ok);
    return vals.map((v) => v === best);
  };
  const strengths = items.map((_, k) => {
    const out: string[] = [];
    // « Le moins cher » seulement entre totaux comparables : chaque modèle a une offre récente au total confirmé.
    const prices = items.map((i) => (i.ref ? offerTotal(i.ref) : null));
    if (prices.every((p) => p !== null) && winners(prices, false)[k]) out.push(`Le moins cher : ${priceText(items[k].ref!)}`);
    for (const { a, vals } of known) if (a.key!=="battery_mah" && winners(vals, a.up)[k]) out.push(`${a.best} : ${a.fmt(vals[k])}`);
    return out;
  });
  const directed: Record<string, boolean> = Object.fromEntries(AXES.filter((a) => a.key !== "chip_score" && a.key !== "battery_mah").map((a) => [a.key, a.up]));
  for (const r of specRows) {
    const ax = r.key;
    if (ax && ax in directed) r.win = winners(items.map((i) => valueOf(i, ax)), directed[ax]);
  }
  for (const r of priceRows) {
    // Mise en avant du prix le plus bas seulement si tous les totaux sont confirmés (aucune livraison inconnue).
    const comparable = (offers: (typeof items)[number]["neuf"][]) => { const t = offers.map((o) => (o ? offerTotal(o) : null)); return t.every((x) => x !== null) ? t : t.map(() => null); };
    if (r.label === "Neuf") r.win = winners(comparable(items.map((i) => i.neuf)), false);
    if (r.label === "Reconditionné") r.win = winners(comparable(items.map((i) => i.reco)), false);
  }
  const sizes=items.map(i=>({name:i.m.name,h:toNum(i.specs.height_mm),w:toNum(i.specs.width_mm)}));
  const names = items.map((i) => i.m.name);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl sm:text-6xl">{heading}</h1>
        {backToResults && <Link href={backToResults} className="btn btn-ghost min-h-[44px] text-sm"><IconBack /> Retour à mes résultats</Link>}
      </div>
      {intro}
      {answers && (
        <p className="text-sm text-muted mt-2">
          Tes {items.length} choix dans l&apos;ordre du classement · budget {euros(answers.budget)} · priorité : {PRIORITY_LABELS[answers.priorities[0]]}.
        </p>
      )}
      <a href="#caracteristiques" className="inline-block underline mt-3">Aller aux caractéristiques ↓</a>
      <Duel priority={answers?.priorities[0] ?? "general"} current={typeof sp.current==="string" ? sp.current : ""}
        phones={items.map(i=>({
          id:i.m.id, name:i.m.name, release:i.m.release_date, evidence:evidence(i.m.id,i.specs.battery_mah), visual:cardVisual(i.thumb,i.m.form_factor,i.m.brand_id,i.m.id),
          specs:{...i.specs, autonomy_h:i.measured.autonomy_h, charge_measured:i.measured.charge_measured ?? i.specs.charge_measured}, reviews:pressReviewsFor(i.m.id),
          months:securityDeadline(i.support,today).monthsLeft, storage:i.sel?.storage_gb ?? null,
          price:i.ref ? offerTotal(i.ref) : null, condition:i.ref?.condition ?? null,
          href:ficheHref(i)
        }))}/>
            <ol className={`grid gap-4 mt-6 items-stretch ${items.length === 3 ? "lg:grid-cols-3" : "sm:grid-cols-[1fr_auto_1fr]"}`}>
        {items.map((i, n) => [
          n === 1 && items.length === 2 && (
            <li key="vs" aria-hidden className="hidden sm:grid place-items-center">
              <span className="display grid place-items-center w-14 h-14 rounded-full bg-panel border border-line text-lg">VS</span>
            </li>
          ),
          <li key={i.m.id} className="relative bg-panel rounded-3xl border border-line p-5 grid gap-4 content-start text-center overflow-hidden">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: COMPARE_COLORS[n] }} />
            {items.length===3 && <Link href={ficheHref(i)} tabIndex={-1} aria-hidden className="compare-art" data-brand={i.m.brand_id}>
              <PhoneVisual visual={cardVisual(i.thumb, i.m.form_factor, i.m.brand_id, i.m.id)} alt={i.m.name} stage showcase eager className="w-full h-full" />
            </Link>}
            <div>
              <p className="text-sm font-semibold" style={{ color: `color-mix(in srgb, ${COMPARE_COLORS[n]} 55%, var(--text))` }}>{answers ? `N°${n + 1} · ` : ""}{i.brand?.name ?? ""}</p>
              <h2 className="display text-2xl sm:text-3xl leading-tight mt-1"><Link href={ficheHref(i)} className="hover:underline">{i.m.name}</Link></h2>
              {i.ref ? <p className="mt-1 font-semibold">{priceText(i.ref, budget)}</p>
                : i.dated ? <div className="mt-1" data-price-kind="date"><p className="font-semibold tabular-nums">{euros(i.dated.amount)}</p><p className="text-sm text-muted">{DATED_LABELS.lastSeenDate(dateFr(i.dated.observedAt))} · {i.dated.condition === "neuf" ? "Neuf" : "Reconditionné"}</p><p className="text-sm font-semibold text-warn">{DATED_LABELS.verify}</p></div>
                : <p className="mt-1 text-sm text-muted">Aucune offre récente</p>}
            </div>
            {i.configs.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={elide(`Capacité du ${i.m.name}`)}>
                {i.configs.map((c) => (
                  <Link key={c.id} href={href(param({ id: i.m.id, go: c.storage_gb }))} aria-current={c.id === i.sel?.id ? "true" : undefined}
                    className={`px-3 py-1 min-h-[36px] grid place-items-center text-sm border rounded-full font-semibold ${c.id === i.sel?.id ? "border-text/70 bg-panel-2" : "border-line text-muted"}`}>
                    {storageLabel(c.storage_gb)}
                  </Link>
                ))}
              </div>
            )}
            {items.length===3 && strengths[n].length > 0 && (
              <ul className="grid gap-1.5 text-sm text-left rounded-2xl bg-panel-2 p-3" aria-label={elide(`Points forts du ${i.m.name}`)}>
                {strengths[n].map((t) => (
                  <li key={t} className="flex gap-2 items-start">
                    <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" className="shrink-0 mt-0.5"><circle cx="8" cy="8" r="8" fill={COMPARE_COLORS[n]} /><path d="m4.6 8.2 2.2 2.2 4.6-4.8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-2 mt-auto">
              {i.ref && (
                <a href={i.ref.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary min-h-[44px] text-sm !whitespace-normal">
                  Voir l&apos;offre chez {i.ref.seller}<span className="sr-only"> (nouvel onglet)</span>
                </a>
              )}
              <Link href={ficheHref(i)} className="btn btn-ghost min-h-[44px] text-sm">Voir la fiche</Link>
            </div>
          </li>,
        ])}
      </ol>
      <p className="compare-note">Quand la photo du modèle manque, un visuel générique prend sa place. Les coloris peuvent varier.</p>
      <div className="mt-8" id="caracteristiques" style={{scrollMarginTop:90}}><DiffTable names={names} rows={rows} colors={COMPARE_COLORS} /></div>
      {sizes.every(m=>m.h && m.w) && (
        <section className="pj-sizes mt-8 bg-panel rounded-3xl border border-line p-5 sm:p-8">
         <h2 className="display text-2xl sm:text-3xl">Les formats côte à côte</h2>
         <p className="text-sm text-muted mt-1">Hauteur × largeur en mm, à la même échelle. Les silhouettes sont indicatives.</p>
         <div className="flex items-end justify-center gap-3 sm:gap-10 mt-6">{sizes.map((m,i)=><figure key={i} className="text-center min-w-0 flex-1 max-w-40">
           <svg viewBox={`0 0 ${Math.max(170,...sizes.map(x=>x.w!+8))} ${Math.max(210,...sizes.map(x=>x.h!+12))}`} className="w-full" aria-hidden><rect x={(Math.max(170,...sizes.map(x=>x.w!+8))-m.w!)/2} y={Math.max(204,...sizes.map(x=>x.h!+6))-m.h!} width={m.w!} height={m.h!} rx="10" stroke={COMPARE_COLORS[i]} fill={COMPARE_COLORS[i]} fillOpacity=".14" strokeWidth="2"/><path stroke={COMPARE_COLORS[i]} strokeWidth="3" strokeLinecap="round" d="M75 197h20"/></svg>
           <figcaption className="text-xs sm:text-sm mt-2"><strong>{m.name}</strong><br/>{m.h?.toLocaleString("fr-FR")} × {m.w?.toLocaleString("fr-FR")}</figcaption>
         </figure>)}</div>
        </section>)}
      {radar.length >= 3 && (
        <section className="mt-8 bg-panel rounded-3xl border border-line p-5 sm:p-8 grid gap-6 lg:grid-cols-[1fr_1fr] items-center">
          <div>
            <h2 className="display text-2xl sm:text-3xl">En un coup d&apos;œil</h2>
            <p className="text-sm text-muted mt-2 max-w-md">
              Chaque axe part de zéro. La plus grande valeur du comparatif est au bord et sa moitié à mi-chemin. Pour la légèreté, on utilise l’inverse du poids.
            </p>
            <p className="text-sm mt-2">
              Les mAh indiquent la capacité de la batterie. Une capacité deux fois plus grande ne garantit pas deux fois plus d’autonomie. L’écran, la puce et tes usages comptent aussi.
            </p>
            <dl className="mt-4 grid gap-2 text-sm">
              {radar.map((a) => (
                <div key={a.label} className="grid grid-cols-[110px_1fr] gap-2 border-t border-line pt-2">
                  <dt className="text-muted">{a.label}</dt>
                  <dd className="flex flex-wrap gap-x-4 gap-y-0.5">
                    {a.details.map((d, k) => <span key={k} className="font-semibold tabular-nums" style={{ color: COMPARE_COLORS[k] }}>{d}</span>)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <Radar axes={radar} names={names} colors={COMPARE_COLORS} />
          <BatteryUsage phones={items.map(i=>({id:i.m.id,name:i.m.name,data:evidence(i.m.id,i.specs.battery_mah)}))}/>
        </section>
      )}

      <p className="text-xs text-muted mt-3">
        Caractéristiques annoncées par les fabricants. Prix pour la capacité choisie, offres relevées il y a moins de {OFFER_MAX_AGE_DAYS} jours.
        Une valeur « Information non vérifiée » n&apos;est jamais comptée comme un avantage.
      </p>
    </div>
  );
}
