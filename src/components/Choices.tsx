import { IconDown, IconExternal } from "@/components/Icons";
import { Podium, PodiumCard } from "@/components/Podium";
import { galaxyRange } from "@/lib/galaxy";
import Link from "next/link";
import type { Answers, Choice } from "@/lib/engine";
import { CONDITION_LABELS, formatMatches, rangeEvidence, rangeMode, waterDigit } from "@/lib/engine";
import { PREMIUM_AUTO_FROM } from "@/lib/weights";
import { SIZE_LABELS } from "@/lib/size";
import { dateFr, euros, storageLabel } from "@/lib/format";
import { CHIP_LEVELS, percentileBelow, position, type Scales } from "@/lib/scales";
import { normalizeChip } from "@/lib/chips";
import { bestNorms, GamingAdvice, Priorities, Tradeoffs } from "@/components/Advice";
import { PhoneVisual } from "@/components/PhoneVisual";
import { cardVisual } from "@/lib/visual";
import { ShopLinks } from "@/components/ShopLinks";
import { usedLinks } from "@/lib/shop-links";
import type { MediaRow, UsedMarketOption } from "@/lib/queries";
import { concessions, explainChoices } from "@/lib/explain";
import { toParams, withPatch } from "@/lib/answers";
import { PriceTag } from "@/components/PriceTag";
import { DATED_LABELS } from "@/lib/dated-prices";

/** Prix daté : montant relevé, date, et l'avertissement, affichés ensemble sans clic (jamais « dans ton budget »). */
export function DatedPriceTag({ c, size = "lg" }: { c: Choice; size?: "lg" | "xl" }) {
  if (!c.dated) return null;
  return (
    <div className="leading-tight" data-price-kind="date">
      <p className={`font-extrabold tabular-nums ${size === "xl" ? "text-3xl" : "text-2xl"}`}>{euros(c.dated.amount)}</p>
      <p className="text-sm mt-1">{DATED_LABELS.lastSeenDate(dateFr(c.dated.observedAt))}</p>
      <p className="text-sm font-semibold text-warn">{DATED_LABELS.verify}</p>
    </div>
  );
}

/** Nombre de prix vérifiés, de totaux non confirmés (livraison inconnue) et de prix datés, près du titre. */
function PriceKinds({ choices }: { choices: Choice[] }) {
  const dated = choices.filter((c) => c.kind === "date").length;
  const frais = choices.filter((c) => c.kind !== "date" && c.total === null).length;
  if (!dated && !frais) return null;
  const ok = choices.length - dated - frais;
  const parts = [
    ok ? `${ok} prix vérifié${ok > 1 ? "s" : ""}` : null,
    frais ? `${frais} livraison${frais > 1 ? "s" : ""} à vérifier` : null,
    dated ? `${dated} prix daté${dated > 1 ? "s" : ""} à confirmer` : null,
  ].filter(Boolean).join(" · ");
  const lead = ok === 0 ? (frais ? "Aucun total vérifié aujourd'hui." : `${DATED_LABELS.noneToday}.`) : null;
  return (
    <p role="note" className="mt-2 text-sm" data-price-counts={`${ok}/${frais}/${dated}`}>
      {lead && <span className="font-semibold">{lead} </span>}<span className="font-semibold">{parts}.</span>{" "}
      <span className="text-muted">{ok === 0 && choices.some((c) => c.datedLead) ? "Pistes sans total comparable : aucune n'est désignée comme la moins chère." : [frais ? "Livraison à vérifier : le total n'est pas confirmé, le budget n'est pas garanti." : null, dated ? "Un prix relevé à une date passée peut avoir changé : vérifie-le chez le vendeur." : null].filter(Boolean).join(" ")}</span>{" "}
    </p>
  );
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const dec = (v: number) => String(v).replace(".", ",");

const PRIO_PROFILE: Record<string, string> = {
  video: "la vidéo", fluidite: "la fluidité", ecran: "la qualité d'écran", resistance: "la résistance",
  photo: "la photo", autonomie: "l'autonomie", jeux: "les jeux", une_main: "un format maniable", longevite: "la durée de vie", prix: "le prix le plus bas",
};

/** Résumé du profil en une ligne, et ce qu'on en déduit. */
export function ProfileSummary({ answers }: { answers: Answers }) {
  const bits = [
    `orienté ${answers.priorities.map((p) => PRIO_PROFILE[p]).join(" puis ")}`,
    answers.usage ? `usage ${answers.usage === "leger" ? "léger" : answers.usage === "moyen" ? "régulier" : "intensif"}` : null,
    answers.size ? (answers.size === "compact" ? "écran compact" : answers.size === "grand" ? "grand écran" : answers.size === "pliable" ? "format pliable" : "écran standard") : null,
    answers.forWho ? (answers.forWho === "enfant" ? "pour un enfant ou un ado" : "pour un proche âgé") : null,
    answers.minStorage ? `${storageLabel(answers.minStorage)} minimum` : null,
    answers.keepYears ? `à garder ${answers.keepYears} an${answers.keepYears > 1 ? "s" : ""}` : null,
    answers.os === "ios" ? "iPhone" : answers.os === "android" ? "Android" : null,
  ].filter(Boolean);
  return (
    <p className="text-sm">
      <span className="text-muted">Ton profil :</span> <span className="font-semibold">{bits.join(" · ")}</span>
    </p>
  );
}

function Gauge({ value, label, detail, from, to }: { value: number; label: string; detail: string; from: string; to: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="mt-1.5">
      <div className="relative h-2.5 bg-panel-2 rounded-full overflow-hidden" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label} aria-valuetext={detail}>
        <div className="absolute inset-y-0 left-0 bg-[linear-gradient(90deg,#ff3434,#ffb347_55%,#4ade80)]" style={{ width: "100%", clipPath: `inset(0 ${100 - pct}% 0 0)` }} />
        {[25, 50, 75].map((t) => <span key={t} aria-hidden className="absolute inset-y-0 w-px bg-page/80" style={{ left: `${t}%` }} />)}
      </div>
      <p className="flex justify-between text-[10px] text-muted mt-1 tabular-nums"><span>{from}</span><span>{to}</span></p>
      <p className="text-xs mt-0.5">{detail}</p>
    </div>
  );
}

/** Compléments liés au profil précisé (usage, taille, stockage, durée) : seulement ce que la personne a demandé. */
function profileNotes(c: Choice, answers: Answers, s: Scales): string[] {
  const sp = c.model.specs;
  const out: string[] = [];
  const mah = num(sp.battery_mah), score = num(sp.chip_score), inch = num(sp.screen_in);
  if (answers.usage === "intensif" && (score !== null || mah !== null)) {
    const bits = [score !== null ? `une puce plus puissante que ${percentileBelow(score, s.chip.values)} % des modèles` : null, mah !== null && !answers.priorities.includes("autonomie") ? `une batterie de ${mah.toLocaleString("fr-FR")} mAh (plus grande que ${percentileBelow(mah, s.battery.values)} % des modèles)` : null].filter(Boolean);
    out.push(`Pour ton usage intensif : ${bits.join(" et ")}.`);
  } else if (answers.usage === "leger") {
    out.push("Pour un usage léger, inutile de payer une puissance que tu n'utiliserais pas : il couvre tes besoins.");
  }
  if (answers.size && (inch !== null || c.model.form_factor === "pliable")) {
    const ok = formatMatches(c.model, answers.size);
    const shown = inch !== null ? `Écran de ${dec(inch)}″` : "Format pliable";
    out.push(ok ? `${shown} : le format ${SIZE_LABELS[answers.size]} que tu cherches.`
      : `${shown} : hors du format ${SIZE_LABELS[answers.size]} souhaité.`);
  }
  if (answers.forWho === "enfant") {
    const w = waterDigit(sp.ip);
    if (w !== null && w >= 7) out.push(`Pour un enfant ou un ado : étanche (${sp.ip}), il supporte mieux une chute dans l'eau.`);
    else if (w !== null) out.push(`Pour un enfant ou un ado : résistance à l'eau limitée (${sp.ip}), une coque et une protection d'écran sont conseillées.`);
    else out.push("Pour un enfant ou un ado : étanchéité non communiquée, une coque et une protection d'écran sont conseillées.");
  } else if (answers.forWho === "senior") {
    const bits = [inch !== null ? `un écran de ${dec(inch)}″` : null, mah !== null ? `une batterie de ${mah.toLocaleString("fr-FR")} mAh` : null].filter(Boolean);
    if (bits.length) out.push(`Pour un proche âgé : ${bits.join(" et ")}.`);
  }
  if (answers.minStorage && c.config.storage_gb >= answers.minStorage) out.push(`${storageLabel(c.config.storage_gb)} de stockage, pour ton minimum de ${storageLabel(answers.minStorage)}.`);
  if (c.total !== null && c.kind !== "date") {
    const left = Math.round((answers.budget - c.total) * 100) / 100;
    if (left > 0) out.push(`${euros(left)} sous ton budget, frais inclus.`);
  }
  return out;
}

/** Lien vers la fiche, sur la configuration recommandée (capacité et état). */
export function ficheHref(c: Choice): string {
  const q = new URLSearchParams({ ...(c.config.storage_gb ? { go: String(c.config.storage_gb) } : {}), etat: c.offer.condition });
  return `/telephone/${c.model.id}?${q}`;
}

/** Comparateur pré-rempli : variantes recommandées dans l'ordre du classement, avec le contexte (budget, priorité…). */
export function compareHref(choices: Choice[], answers: Answers): string {
  const ids = choices.map((c) => [c.model.id, c.config.storage_gb, c.offer.condition].join(":")).join(",");
  return `/comparer?ids=${ids}&${toParams(answers)}`;
}

/**
 * Téléphones publiés sans offre vérifiée dans le budget, mais dont la cote d'occasion (prix demandés sur eBay) commence
 * sous le budget. Toujours à part des recommandations : une cote n'est jamais une offre.
 */
export function UsedMarketSection({ budget, options }: { budget: number; options: UsedMarketOption[] }) {
  if (!options.length) return null;
  return (
    <section aria-labelledby="a-trouver-occasion" className="mt-10 rounded-3xl border border-line bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="a-trouver-occasion" className="display text-xl sm:text-2xl">À trouver d&apos;occasion</h2>
        <span className="tag text-muted">Jusqu&apos;à {euros(budget)}</span>
      </div>
      <p className="text-sm text-muted mt-1 max-w-3xl">
        Pas encore d&apos;offre vérifiée par PickJust pour ces téléphones dans ton budget. D&apos;après les annonces d&apos;occasion
        relevées sur eBay, on les trouve le plus souvent dans la fourchette indiquée. Ce sont des prix demandés, pas des offres.
      </p>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
        {options.map((o) => (
          <li key={o.modelId} className="bg-panel-2 rounded-2xl p-4 grid gap-2 content-start">
            <p className="font-extrabold text-lg leading-tight"><Link href={`/telephone/${o.modelId}?go=${o.storageGb}`} className="hover:underline underline-offset-2">{o.name}</Link> <span className="text-sm font-bold text-muted">{storageLabel(o.storageGb)}</span></p>
            <p className="text-sm">La plupart des annonces : <strong className="tabular-nums">{euros(o.market.p25)} – {euros(o.market.p75)}</strong></p>
            <p className="text-xs text-muted">Cote sur {o.market.count} annonces d&apos;occasion du {dateFr(o.market.from)} au {dateFr(o.market.to)}</p>
            <UsedLinks brand={o.brand} name={o.name} storage={o.storageGb} budget={budget} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted mt-3">Fourchette centrale : la moitié des annonces comparables (même modèle, même capacité, ni bloqué ni pour pièces) se situe entre ces deux prix. Vérifie l&apos;état de la batterie, la garantie et que le téléphone n&apos;est pas bloqué avant d&apos;acheter.</p>
    </section>
  );
}

/** Liens reconditionné (Back Market, mis en avant) puis occasion, filtrés jusqu'au budget. */
function UsedLinks({ brand, name, storage, budget }: { brand: string; name: string; storage?: number | null; budget: number }) {
  const [refurb, ...used] = usedLinks(brand, name, storage ?? null, budget);
  return (
    <div className="grid gap-1.5 text-sm">
      <a href={refurb.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost min-h-[40px] text-sm justify-center w-full !whitespace-normal !px-4 text-center">
        Reconditionné sur Back Market <IconExternal /><span className="sr-only"> (nouvel onglet)</span>
      </a>
      <p className="text-muted">
        Occasion :{" "}
        {used.map((l, i) => (
          <span key={l.id}>{i > 0 && " · "}<a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-text">{l.id === "ebay" ? "eBay" : "Leboncoin"} ↗</a></span>
        ))}
      </p>
    </div>
  );
}

/** Repères chiffrés courts, sans jugement : ce que la fiche publie. */
function highlights(c: Choice, answers: Answers): string[] {
  const sp = c.model.specs;
  const score = num(sp.chip_score), hz = num(sp.refresh_hz), mah = num(sp.battery_mah), g = num(sp.weight_g), inch = num(sp.screen_in);
  return [
    !answers.priorities.includes("jeux") && score !== null ? `Puissance ${score}/100` : null,
    inch !== null ? `${dec(inch)}″${hz ? ` · ${hz} Hz` : ""}` : null,
    mah !== null ? `${mah.toLocaleString("fr-FR")} mAh` : null,
    g !== null ? `${g} g` : null,
  ].filter((x): x is string => !!x);
}

/** Intention de gamme : ce qui a été appliqué, et comment le désactiver (au-dessus des cartes). */
export function RangeNote({ answers, choices, today }: { answers: Answers; choices: Choice[]; today: Date }) {
  const mode = rangeMode(answers);
  const premium = choices.filter((c) => rangeEvidence(c.model, today).level === "haut").length;
  const off = <Link href={`/resultats?${withPatch(answers, { range: "meilleur" })}`} className="underline underline-offset-2">Voir le meilleur dans mon budget, toutes gammes</Link>;
  if (mode === "haut-auto") {
    if (premium === choices.length) return (
      <p role="note" className="mt-2 text-sm">
        <span className="font-semibold">Sélection haut de gamme.</span>{" "}
        <span className="text-muted">À partir de {euros(PREMIUM_AUTO_FROM)}, on retient les modèles dont la puissance, la photo ou la vidéo le prouvent{choices.length < 3 ? ` (${choices.length === 1 ? "un seul convient" : "seuls deux conviennent"} à tes critères)` : ""}.</span>{" "}{off}
      </p>
    );
    return <p role="note" className="mt-2 text-sm"><span className="font-semibold">Aucun haut de gamme confirmé</span> <span className="text-muted">dans ton budget avec tes critères : voici les meilleurs choix disponibles.</span></p>;
  }
  if (mode === "haut-exige") return (
    <p role="note" className="mt-2 text-sm">
      <span className="font-semibold">Haut de gamme uniquement.</span>{" "}
      <span className="text-muted">{choices.length < 3 ? `${choices.length === 1 ? "Un seul modèle" : "Seuls deux modèles"} haut de gamme prouvé${choices.length === 1 ? "" : "s"} correspond${choices.length === 1 ? "" : "ent"} à tes critères.` : "Seuls les modèles dont la gamme est prouvée sont proposés."}{answers.priorities[0] === "prix" ? " Le moins cher passe devant." : ""}</span>
    </p>
  );
  if (mode === "eco") {
    const p0 = answers.priorities[0];
    const met = p0 === "prix" || (choices[0]?.norms?.[p0] ?? 0) >= 0.5;
    return (
      <p role="note" className="mt-2 text-sm">
        <span className="font-semibold">Économiser au maximum.</span>{" "}
        <span className="text-muted">{met ? "La moins chère des offres qui répondent à ta priorité principale passe devant." : "Aucune offre ne répond pleinement à ta priorité principale : classement par pertinence."}</span>
      </p>
    );
  }
  return null;
}

/** Économies possibles hors haut de gamme, présentées à part du podium, avec leurs concessions. */
export function SavingsList({ savings, reference, answers }: { savings: Choice[]; reference: Choice; answers: Answers }) {
  if (!savings.length) return null;
  const ref = reference.total ?? reference.shown;
  return (
    <aside aria-labelledby="economies" className="rounded-3xl bg-panel border border-line p-5 sm:p-6">
      <h3 id="economies" className="font-bold text-lg">Économiser, avec des concessions</h3>
      <p className="text-sm text-muted mt-1">Hors haut de gamme, moins chers que la sélection ci-dessus. Ce ne sont pas des équivalents.</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {savings.map((c) => {
          const lost = concessions(c, reference, answers);
          const price = c.total ?? c.shown;
          return (
            <li key={c.model.id} className="rounded-2xl bg-panel-2 p-4 text-sm grid gap-1">
              <Link href={ficheHref(c)} className="font-bold text-base hover:underline">{c.model.name}</Link>
              <span>{euros(price)}{c.total === null ? " (frais à vérifier)" : ""} · {euros(Math.round((ref - price) * 100) / 100)} de moins que le {reference.model.name}</span>
              <span className="text-muted">{lost.length ? `Concession : moins bon sur ${lost.map((p) => PRIO_PROFILE[p]).join(", ")}.` : "Pas de recul net sur tes priorités d'après les données disponibles ; la gamme reste inférieure."}</span>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function ChoicesSection({ choices, answers, scales, thumbs, today, notice, savings = [] }: { choices: Choice[]; answers: Answers; scales: Scales; thumbs: Map<string, MediaRow>; today: Date; notice?: string; savings?: Choice[] }) {
  const lowest=Math.min(...choices.map(c=>c.kind==="date"?Infinity:c.total??Infinity));
  const leads = choices.length > 0 && choices.every((c) => c.datedLead);
  const ex = explainChoices(choices, answers, today);
  const best = bestNorms(choices);
  return (
    <section aria-labelledby="choix" className="grid gap-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="choix" className="display text-2xl sm:text-4xl">
            {leads ? <>Pistes à vérifier</> : choices.length > 1 ? <>Nos <span className="text-red">{choices.length} choix</span> pour toi</> : <>Notre choix pour toi</>}
          </h2>
          {choices.length > 1 ? (
            <Link href={compareHref(choices, answers)} className="btn btn-ghost min-h-[44px] text-sm">Comparer mes {choices.length} choix</Link>
          ) : choices.length === 1 ? (
            <Link href={ficheHref(choices[0])} className="btn btn-ghost min-h-[44px] text-sm">Voir sa fiche</Link>
          ) : null}
        </div>
        <div className="mt-2 text-muted"><ProfileSummary answers={answers} /></div>
        <div className="mt-3"><Priorities a={answers} notice={notice} /></div>
        <GamingAdvice a={answers} models={choices.map(c => c.model)} />
        <RangeNote answers={answers} choices={choices} today={today} />
        <PriceKinds choices={choices} />
        {(() => {
          // Préférence de format (non exigée) que tout ou partie du podium ne respecte pas : le dire avant les cartes.
          if (!answers.size || answers.sizeStrict) return null;
          const ok = choices.filter((c) => formatMatches(c.model, answers.size!)).length;
          if (ok === choices.length) return null;
          return (
            <p role="note" className="mt-2 text-sm">
              <span className="font-semibold">{ok} sur {choices.length} au format {SIZE_LABELS[answers.size]}.</span>{" "}
              <span className="text-muted">{ok === 0 ? "Aucun choix ne respecte ta préférence de format : le reste de tes critères a primé." : "Les autres ne respectent pas ta préférence de format."}</span>{" "}
              <Link href={`/resultats?${withPatch(answers, { sizeStrict: true })}`} className="underline underline-offset-2">N&apos;afficher que le format {SIZE_LABELS[answers.size]}</Link>
            </p>
          );
        })()}
        {ex.shared && <p className="mt-2 text-sm text-muted"><span className="font-semibold text-text">Point commun :</span> {ex.shared}</p>}
      </div>
      <Podium count={choices.length} unranked={leads}>
        {choices.map((c, i) => {
          const sp = c.model.specs;
          const first = i === 0;
          const isDated = c.kind === "date";
          const margin=c.total!==null&&!isDated?Math.round((answers.budget-c.total)*100)/100:null;
          const cheapest = !first && !isDated && c.total === lowest && choices.every(v => v.total !== null && v.kind !== "date") && lowest < (choices[0].total ?? Infinity);
          const chip = normalizeChip(sp.chip) ?? (typeof sp.chip === "string" ? sp.chip : null);
          const tier = num(sp.chip_tier);
          const score = num(sp.chip_score);
          const ram = c.config.ram_gb ?? num(sp.ram_gb);
          const mah = num(sp.battery_mah);
          // Titre, « Voir la fiche » et lien vendeur mènent à la même configuration (capacité et état).
          const href = ficheHref(c);
          const item = ex.items[i];
          const chips = highlights(c, answers);
          return (
            <PodiumCard key={c.model.id} count={choices.length} index={i} model={c.model} unranked={leads}>
                <Link href={href} tabIndex={-1} aria-hidden className={`pj-product block mx-auto overflow-hidden rounded-2xl ${first ? "w-[166px] sm:w-[178px]" : "w-[144px]"} aspect-[4/5]`}>
                  <PhoneVisual visual={cardVisual(thumbs.get(c.model.id) ?? null, c.model.form_factor, c.model.brand_id, c.model.id)} alt={c.model.name} stage bare caption refurb={c.offer.condition === "reconditionne"} className="w-full h-full" />
                </Link>

                <div className="pj-pick-head">
                  <h3 className={`leading-tight ${first ? "display text-3xl sm:text-4xl" : "font-extrabold text-2xl"}`}><Link href={href} className="hover:underline">{c.model.name}</Link></h3>
                  <p className="text-sm text-muted mt-1">{[galaxyRange(c.model)?.label, c.config.storage_gb ? storageLabel(c.config.storage_gb) : "Capacité à vérifier", CONDITION_LABELS[c.offer.condition]].filter(Boolean).join(" · ")}</p>
                  <div className="mt-3">{isDated ? <DatedPriceTag c={c} size={first ? "xl" : "lg"} /> : <PriceTag offer={c.offer} budget={answers.budget} size={first ? "xl" : "lg"} stacked />}</div>
                  {cheapest && <p className="text-sm font-semibold">Le prix le plus bas du podium</p>}
                  {margin!==null && margin>0 && <p className="pj-margin">{euros(margin)} sous ton budget</p>}
                </div>

                {chips.length > 0 && (
                  <ul className="pj-specs" aria-label="Repères">
                    {chips.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                )}

                <div className="grid gap-2 min-w-0" aria-label="Pourquoi ce choix">
                  {c.diversity && (
                    <p className="text-xs text-muted">
                      Tu hésites entre iPhone et Android : voici le meilleur {c.diversity === "ios" ? "iPhone" : "Android"} dans ton budget
                      {c.otherCondition ? `, en ${c.offer.condition === "occasion" ? "occasion" : "reconditionné"} (un état que tu n'avais pas coché)` : ""}.
                    </p>
                  )}
                  <p className={`font-semibold leading-snug ${first ? "text-[1.05rem]" : ""}`}>{item.lead}</p>
                  <Tradeoffs a={answers} model={c.model} norms={c.norms} today={today} best={best} />
                  {item.tradeoff && !item.tradeoff.startsWith("moins bien placé") && !item.tradeoff.startsWith("le critère") && <p className="pj-limit"><strong>Compromis</strong> · {item.tradeoff}</p>}
                  {(item.versus||item.behind||item.press||item.limit||item.others)&&<div className="pj-why grid gap-2 text-sm leading-snug" aria-label="Pourquoi ce classement">
                    {item.versus && <p className="pj-why-up"><span className="font-semibold text-text">{first ? "Pourquoi il est N°1" : "Pourquoi le choisir"}</span> {item.versus}</p>}
                    {item.behind && !leads && <p className="pj-why-down"><span className="font-semibold text-text">Pourquoi il est N°{i + 1}</span> {item.behind}</p>}
                    {item.press && <p className="text-muted"><span className="font-semibold text-text/80">Ce qu&apos;en dit la presse · </span>{item.press.replace(/^Avis des tests \(\d+\)\s*:\s*/, "")}</p>}
                    {item.limit && <p className="text-xs text-muted">{item.limit}</p>}
                    {item.others && <p className="text-xs text-muted">{item.others}</p>}
                  </div>}
                </div>

                <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  <a href={isDated && c.dated ? c.dated.url : c.offer.url} target="_blank" rel="noopener noreferrer" className={`btn ${first && !isDated ? "btn-primary" : "btn-ghost"} min-h-[44px] text-sm !whitespace-normal text-center`}>
                    {isDated ? `${DATED_LABELS.button} chez ${c.offer.seller}` : c.total !== null ? `Voir l'offre chez ${c.offer.seller}` : `Vérifier chez ${c.offer.seller}`}<span className="sr-only"> ({storageLabel(c.config.storage_gb)}, nouvel onglet)</span>
                  </a>
                  <Link href={href} className="btn btn-ghost min-h-[44px] text-sm">Voir la fiche</Link>
                </div>
              <details className="group mt-auto border-t border-line pt-3">
                <summary className="cursor-pointer list-none min-h-[44px] flex items-center justify-between text-sm font-semibold text-muted hover:text-text">
                  Voir les détails <span aria-hidden className="pj-chev group-open:rotate-180"><IconDown /></span>
                </summary>
                {(() => {
                  const notes = profileNotes(c, answers, scales);
                  return notes.length ? (
                    <div className="mt-2 border-l-2 border-line pl-3">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-muted">Pour ton profil</p>
                      <ul className="mt-1.5 grid gap-1 text-sm">
                        {notes.map((r) => <li key={r}>• {r}</li>)}
                      </ul>
                    </div>
                  ) : null;
                })()}
                <dl className="mt-3 grid gap-3 text-sm">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-muted font-bold">Processeur</dt>
                    <dd className="font-semibold">{chip ?? "Non publié"}</dd>
                    {score !== null && (
                      <Gauge value={position(score, scales.chip)} label="Puissance du processeur"
                        detail={`Indice ${score}/100${tier ? ` (${CHIP_LEVELS[tier]})` : ""} : plus puissant que ${percentileBelow(score, scales.chip.values)} % des smartphones du catalogue.`}
                        from="Moins puissant" to="Plus puissant" />
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 content-start">
                    <div>
                      <dt className="text-[11px] uppercase tracking-wider text-muted font-bold">Mémoire vive</dt>
                      <dd className="font-semibold">{ram ? `${ram} Go` : "Non publiée"}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wider text-muted font-bold">Stockage</dt>
                      <dd className="font-semibold">{c.config.storage_gb ? storageLabel(c.config.storage_gb) : "Selon l'offre"}</dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-muted font-bold">Batterie (capacité annoncée)</dt>
                    <dd className="font-semibold">{mah ? `${mah.toLocaleString("fr-FR")} mAh` : "Non publiée"}</dd>
                    {mah !== null && (
                      <Gauge value={position(mah, scales.battery)} label="Capacité de la batterie"
                        detail={`Plus grande que ${percentileBelow(mah, scales.battery.values)} % des smartphones du catalogue.`}
                        from={`${scales.battery.min.toLocaleString("fr-FR")} mAh`} to={`${scales.battery.max.toLocaleString("fr-FR")} mAh`} />
                    )}
                  </div>
                </dl>
                <div className="mt-3"><ShopLinks compact title="Ailleurs" brand={c.model.brand_name} name={c.model.name} storageGb={c.config.storage_gb || null} /></div>
              </details>
            </PodiumCard>
          );
        })}
      </Podium>
      <SavingsList savings={savings} reference={choices[0]} answers={answers} />
      <p className="text-xs text-muted">
        Les jauges situent chaque téléphone entre le moins et le plus performant de notre catalogue. La batterie indiquée est la capacité annoncée par le fabricant.
      </p>
    </section>
  );
}
