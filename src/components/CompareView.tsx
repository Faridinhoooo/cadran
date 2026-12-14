import {Upgrade} from "./Upgrade";
import {CurrentPhone} from "@/components/StudioControls";
import {allModels} from "@/lib/queries";
import type { ReactNode } from "react";
import Link from "next/link";
import { configsFor, getBrand, getModel, mediaFor, specsFor, specMap, displaySupportFor } from "@/lib/queries";
import { CONDITION_LABELS, OFFER_MAX_AGE_DAYS, PRIORITY_LABELS, isFresh, offerTotal, type Priority } from "@/lib/engine";
import { parseAnswers, toParams } from "@/lib/answers";
import { priceStatus, priceText } from "@/lib/price";
import { NR, euros, releaseLabel, specText, storageLabel } from "@/lib/format";
import { securityDeadline, securityHeadline, upgradesDeadline } from "@/lib/support";
import { PhoneVisual } from "@/components/PhoneVisual";
import { cardVisual } from "@/lib/visual";
import { catalogValues } from "@/lib/scales";
import { Radar, type RadarAxis } from "@/components/Radar";
import { DiffTable, type DiffRow } from "@/components/DiffTable";


const KEYS: [string, string, string][] = [
  ["Écran", "screen_in", "Diagonale"], ["Écran", "screen_tech", "Technologie"], ["Écran", "resolution", "Résolution"], ["Écran", "refresh_hz", "Fréquence"], ["Écran", "ppi", "Densité de pixels"], ["Écran", "peak_nits", "Luminosité max."],
  ["Format", "height_mm", "Hauteur"], ["Format", "width_mm", "Largeur"], ["Format", "thickness_mm", "Épaisseur"], ["Format", "weight_g", "Poids"],
  ["Performances", "chip", "Processeur"], ["Performances", "gpu", "Puce graphique"], ["Performances", "ram_gb", "RAM"], ["Performances", "storage_ufs", "Stockage (type)"], ["Performances", "expandable", "Extension microSD"],
  ["Photo et vidéo", "cameras", "Appareils photo"], ["Photo et vidéo", "ois", "Stabilisation optique"], ["Photo et vidéo", "optical_zoom", "Zoom optique"], ["Photo et vidéo", "video", "Vidéo"],
  ["Batterie", "battery_mah", "Capacité"], ["Batterie", "charge_w", "Charge filaire"], ["Batterie", "wireless", "Sans fil"], ["Batterie", "wireless_w", "Sans fil (puissance)"],
  ["Connectivité", "five_g", "5G"], ["Connectivité", "esim", "eSIM"], ["Connectivité", "nfc", "NFC"], ["Connectivité", "ip", "Indice de protection"],
];

/** Groupe de lignes affiché juste après le prix, selon la priorité principale. */
const PRIORITY_GROUP: Partial<Record<Priority, string>> = {
  photo: "Photo et vidéo", longevite: "Suivi logiciel", jeux: "Performances", une_main: "Format", autonomie: "Batterie",
};

/** Couleur de chaque modèle comparé (en-tête, radar, tableau). */
export const COMPARE_COLORS = ["#aa01ff", "#4f8cff", "#ff5fd2"];

const toNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
/** Axes du radar : caractéristique, sens (plus haut = mieux ?), libellé, mise en forme. */
const AXES: { key: string; up: boolean; label: string; fmt: (v: number) => string; best: string }[] = [
  { key: "chip_score", up: true, label: "Puissance", fmt: (v) => `indice ${v}/100`, best: "Processeur le plus puissant" },
  { key: "battery_mah", up: true, label: "Batterie", fmt: (v) => `${v.toLocaleString("fr-FR")} mAh`, best: "Plus grande batterie" },
  { key: "charge_w", up: true, label: "Charge", fmt: (v) => `${v} W`, best: "Charge filaire la plus rapide" },
  { key: "refresh_hz", up: true, label: "Fluidité écran", fmt: (v) => `${v} Hz`, best: "Écran le plus fluide" },
  { key: "ram_gb", up: true, label: "Mémoire", fmt: (v) => `${v} Go de RAM`, best: "Plus de mémoire vive" },
  { key: "weight_g", up: false, label: "Légèreté", fmt: (v) => `${v} g`, best: "Le plus léger" },
];
/** Rang dans le catalogue, 0–100 (égalités comptées pour moitié). */
function rank(v: number, all: number[], up: boolean): number {
  if (!all.length) return 50;
  const below = all.filter((x) => (up ? x < v : x > v)).length, eq = all.filter((x) => x === v).length;
  return Math.round(((below + eq / 2) / all.length) * 100);
}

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
    return { m, configs, sel, cond, specs: specMap(specsFor(id)), support: displaySupportFor(id), thumb: mediaFor(id)[0] ?? null, brand: getBrand(m.brand_id), neuf, reco, ref };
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
          {backToResults && <Link href={backToResults} className="btn btn-ghost">← Retour à mes résultats</Link>}
        </div>
      </div>
    );
  }

  const key = (it: (typeof items)[number], go?: number) => [it.m.id, go ?? it.sel?.storage_gb, it.cond].filter((x) => x !== undefined && x !== null).join(":");
  const param = (override: { id: string; go: number }) =>
    items.map((it) => (it.m.id === override.id ? key(it, override.go) : key(it))).join(",");
  const href = (q: string) => `/comparer?ids=${q}${context ? `&${context}` : ""}`;
  const ficheHref = (it: (typeof items)[number]) =>
    `/telephone/${it.m.id}?${new URLSearchParams({ ...(it.sel ? { go: String(it.sel.storage_gb) } : {}), ...(it.cond ? { etat: it.cond } : {}) })}`;
  const budget = answers?.budget ?? null;

  const priceRows: DiffRow[] = [
    { group: "Prix", label: "Capacité", values: items.map((i) => (i.sel ? storageLabel(i.sel.storage_gb) : NR)) },
    ...(answers ? [{ group: "Prix", label: `Offre recommandée (budget ${euros(answers.budget)})`, values: items.map((i) => (i.ref ? `${priceText(i.ref, budget)} · ${CONDITION_LABELS[i.ref.condition]} · ${i.ref.seller}` : "Aucune offre récente")) }] : []),
    { group: "Prix", label: "Neuf", values: items.map((i) => (i.neuf ? `${priceText(i.neuf)} · ${i.neuf.seller}` : "Aucune offre récente")) },
    { group: "Prix", label: "Reconditionné", values: items.map((i) => (i.reco ? `${priceText(i.reco)} · ${i.reco.seller}` : "Aucune offre récente")) },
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
  const specRows: DiffRow[] = KEYS.map(([group, k, label]) => ({
    group, label,
    values: items.map((i) => (k === "ram_gb" && i.sel?.ram_gb ? specText(k, i.sel.ram_gb)
      : k === "ip" && i.specs.ip == null && i.specs.ip_aucun === true ? "Aucun indice IP déclaré" : specText(k, i.specs[k]))),
  }));
  // Prix d'abord, puis les lignes liées à la priorité (photo avant processeur, suivi en tête pour la longévité…).
  const focus = answers ? PRIORITY_GROUP[answers.priorities[0]] : undefined;
  const all = [...priceRows, ...followRows, ...specRows];
  const rows = focus ? [...priceRows, ...all.filter((r) => r.group === focus), ...all.filter((r) => r.group !== "Prix" && r.group !== focus)] : all;

  // Valeurs numériques connues de chaque modèle, pour le radar, les points forts et les meilleures valeurs du tableau.
  const valueOf = (i: (typeof items)[number], key: string) => key === "ram_gb" ? toNum(i.sel?.ram_gb) ?? toNum(i.specs.ram_gb) : toNum(i.specs[key]);
  const known = AXES.map((a) => ({ a, vals: items.map((i) => valueOf(i, a.key)) })).filter((x) => x.vals.every((v) => v !== null)) as { a: (typeof AXES)[number]; vals: number[] }[];
  const radar: RadarAxis[] = known.map(({ a, vals }) => ({ label: a.label, values: vals.map((v) => rank(v, catalogValues(a.key), a.up)), details: vals.map(a.fmt) }));
  const winners = (vals: (number | null)[], up: boolean) => {
    const ok = vals.filter((v): v is number => v !== null);
    if (ok.length < 2 || new Set(ok).size === 1) return vals.map(() => false);
    const best = up ? Math.max(...ok) : Math.min(...ok);
    return vals.map((v) => v === best);
  };
  const strengths = items.map((_, k) => {
    const out: string[] = [];
    const prices = items.map((i) => (i.ref ? priceStatus(i.ref).amount : null));
    if (winners(prices, false)[k] && items[k].ref) out.push(`Le moins cher : ${priceText(items[k].ref!)}`);
    for (const { a, vals } of known) if (winners(vals, a.up)[k]) out.push(`${a.best} : ${a.fmt(vals[k])}`);
    return out;
  });
  const directed: Record<string, boolean> = Object.fromEntries(AXES.filter((a) => a.key !== "chip_score").map((a) => [a.key, a.up]));
  for (const r of specRows) {
    const ax = KEYS.find(([g, , l]) => g === r.group && l === r.label)?.[1];
    if (ax && ax in directed) r.win = winners(items.map((i) => valueOf(i, ax)), directed[ax]);
  }
  for (const r of priceRows) {
    if (r.label === "Neuf") r.win = winners(items.map((i) => (i.neuf ? priceStatus(i.neuf).amount : null)), false);
    if (r.label === "Reconditionné") r.win = winners(items.map((i) => (i.reco ? priceStatus(i.reco).amount : null)), false);
  }
  const sizes=items.map(i=>({name:i.m.name,h:toNum(i.specs.height_mm),w:toNum(i.specs.width_mm)}));
  const names = items.map((i) => i.m.name);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl sm:text-6xl">{heading}</h1>
        {backToResults && <Link href={backToResults} className="btn btn-ghost min-h-[44px] text-sm">← Retour à mes résultats</Link>}
      </div>
      {intro}
      {answers && (
        <p className="text-sm text-muted mt-2">
          Tes {items.length} choix dans l&apos;ordre du classement · budget {euros(answers.budget)} · priorité : {PRIORITY_LABELS[answers.priorities[0]]}.
        </p>
      )}
      {items.length===2 && items[0].m.id!==items[1].m.id && <Upgrade key={names.join("|")} phones={items.map(i=>({name:i.m.name,id:i.m.id,data:{...Object.fromEntries(["weight_g","refresh_hz","screen_in","width_mm","charge_w"].map(k=>[k,valueOf(i,k)])),storage:i.sel?.storage_gb??null}}))}/>}
            <ol className={`grid gap-4 mt-6 items-stretch ${items.length === 3 ? "lg:grid-cols-3" : "sm:grid-cols-[1fr_auto_1fr]"}`}>
        {items.map((i, n) => [
          n === 1 && items.length === 2 && (
            <li key="vs" aria-hidden className="hidden sm:grid place-items-center">
              <span className="display grid place-items-center w-14 h-14 rounded-full bg-panel border border-line text-lg">VS</span>
            </li>
          ),
          <li key={i.m.id} className="relative bg-panel rounded-3xl border border-line p-5 grid gap-4 content-start text-center overflow-hidden">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: COMPARE_COLORS[n] }} />
            <Link href={ficheHref(i)} tabIndex={-1} aria-hidden className="compare-art" data-brand={i.m.brand_id}>
              <PhoneVisual visual={cardVisual(i.thumb, i.m.form_factor, i.m.brand_id, i.m.id)} alt={i.m.name} stage showcase eager className="w-full h-full" />
            </Link>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: `color-mix(in srgb, ${COMPARE_COLORS[n]} 55%, var(--text))` }}>{answers ? `N°${n + 1} · ` : ""}{i.brand?.name ?? ""}</p>
              <h2 className="display text-2xl sm:text-3xl leading-tight mt-1"><Link href={ficheHref(i)} className="hover:underline">{i.m.name}</Link></h2>
              {i.ref ? <p className="mt-1 font-semibold">{priceText(i.ref, budget)}</p> : <p className="mt-1 text-sm text-muted">Aucune offre récente</p>}
            </div>
            {i.configs.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={`Capacité du ${i.m.name}`}>
                {i.configs.map((c) => (
                  <Link key={c.id} href={href(param({ id: i.m.id, go: c.storage_gb }))} aria-current={c.id === i.sel?.id ? "true" : undefined}
                    className={`px-3 py-1 min-h-[36px] grid place-items-center text-sm border rounded-full font-semibold ${c.id === i.sel?.id ? "border-text/70 bg-panel-2" : "border-line text-muted"}`}>
                    {storageLabel(c.storage_gb)}
                  </Link>
                ))}
              </div>
            )}
            {strengths[n].length > 0 && (
              <ul className="grid gap-1.5 text-sm text-left rounded-2xl bg-panel-2 p-3" aria-label={`Points forts du ${i.m.name}`}>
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
              Chaque axe situe le modèle parmi les smartphones du catalogue PickJust : au centre les plus faibles, au bord les meilleurs.
              Seules les caractéristiques connues pour tous les modèles comparés sont tracées.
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
        </section>
      )}
      <div className="mt-8">
        <DiffTable names={names} rows={rows} colors={COMPARE_COLORS} />
      </div>
      <p className="text-xs text-muted mt-3">
        Caractéristiques annoncées par les fabricants. Prix pour la capacité choisie, offres relevées il y a moins de {OFFER_MAX_AGE_DAYS} jours.
        Une valeur « Information non vérifiée » n&apos;est jamais comptée comme un avantage.
      </p>
    </div>
  );
}
