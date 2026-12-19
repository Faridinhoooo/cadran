import { IconCheck, IconExternal, IconNext } from "@/components/Icons";
import { Podium, PodiumCard } from "@/components/Podium";
import { galaxyRange } from "@/lib/galaxy";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { parseAnswers, setPriorityAt, toggleUsage, toParams, withPatch } from "@/lib/answers";
import { CONDITION_LABELS, OFFER_MAX_AGE_DAYS, meetsModelRequirements, PRIORITY_LABELS, rangeEvidence, rangeMode, rangeSavings, recommend, topChoices, type Answers, type Condition, type Funnel, type Priority, type Recommendation, type Result, type UseCase, type VerifyCard } from "@/lib/engine";
import { brands, candidates, catalogSummaries, marketFor, merchantSyncs, thumbnails, usedMarketOptions } from "@/lib/queries";
import { dateTimeFr, euros, sourceLabel, storageLabel } from "@/lib/format";
import { GUIDE_BUDGETS } from "@/lib/budget-guide";
import { SecurityLine, Thumb, BudgetGauge } from "@/components/ui";
import { ShopLinks } from "@/components/ShopLinks";
import { offerRel } from "@/lib/site-config";
import { ChoicesSection, UsedMarketSection } from "@/components/Choices";
import { budgetInput } from "@/lib/money";
import { PriceTag } from "@/components/PriceTag";
import { scales } from "@/lib/scales";
import { shopLinks, usedLinks } from "@/lib/shop-links";
import { stepUpModel } from "@/lib/step-up";
import { budgetSearchLinks, catalogLeads, segmentsForBudget } from "@/lib/pistes";
import { PREMIUM_AUTO_FROM } from "@/lib/weights";
import { segmentOf } from "@/lib/chips";
import { keepYearsVerdict } from "@/lib/support";
import { ShareButton } from "@/components/ShareButton";
import { PhoneVisual } from "@/components/PhoneVisual";
import { cardVisual } from "@/lib/visual";
import { bestNorms, BudgetAdvice, GamingAdvice, Priorities, Tradeoffs } from "@/components/Advice";
import { previousAnswers, rankProfiles, unchangedNotice } from "@/lib/advice";
import { displaySupportFor, pressReviewsFor, publicationSecurity, specMap, specsFor } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ton résultat", robots: { index: false, follow: true } };

/** Gamme prouvée (rangeEvidence) : jamais déduite de la seule puce. « non » : aucune étiquette. */
const RANGE_LABEL: Record<"haut" | "incertain" | "non", string | null> = { haut: "Haut de gamme", incertain: "Gamme incertaine", non: null };

const RANGE_SHORT: Record<"" | "meilleur" | "haut" | "eco", string> = {
  "": "Automatique", meilleur: "Le meilleur dans mon budget", haut: "Haut de gamme uniquement", eco: "Économiser au maximum",
};

const USE_SHORT: Record<UseCase, string> = {
  photo: "Prendre des photos", video: "Filmer", jeux: "Jouer", media: "Vidéos et réseaux sociaux", travail: "Travailler", appels: "Surtout appels et messages",
};

const PRIO_SHORT: Record<Priority, string> = {
  photo: "Appareil photo", video: "Qualité vidéo", autonomie: "Autonomie", fluidite: "Fluidité", jeux: "Performances en jeu", ecran: "Qualité d'écran", resistance: "Résistance", une_main: "Utilisation à une main", longevite: "Le garder longtemps", prix: "Dépenser le moins possible",
};

function EditRow({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="cursor-pointer list-none px-4 py-3 min-h-[56px] grid grid-cols-[1fr_auto] items-center gap-x-3 hover:bg-panel-2/60 transition-colors">
        <span className="min-w-0">
          <span className="block text-[11px] uppercase tracking-wider text-muted font-bold">{label}</span>
          <span className="block font-semibold leading-snug">{value}</span>
        </span>
        <span aria-hidden className="text-muted text-sm group-open:rotate-180 transition-transform">▾</span>
        <span className="sr-only">Modifier</span>
      </summary>
      <div className="px-4 pb-4 flex flex-wrap gap-2">{children}</div>
    </details>
  );
}

function Opt({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={`/resultats?${href}`} aria-current={on ? "true" : undefined} className={`px-3.5 py-2 border rounded-full text-sm font-semibold ${on ? "border-text/60 bg-panel-2" : "border-line text-muted hover:text-text hover:border-text/30"}`}>
      {on && <IconCheck />}
      {children}
    </Link>
  );
}

function PickCard({ p, rank, today, answers }: { p: Recommendation; rank: number; today: Date; answers: Answers }) {
  const thumbs = thumbnails();
  const market = answers.conditions.includes("occasion") ? marketFor(p.config.id, today) : null;
  const first = rank === 0;
  return (
    <article className={`bg-panel border ${first ? "border-red" : "border-line"} cut p-5 sm:p-7`} aria-labelledby={`pick-${rank}`}>
      <p className="tag mb-4"><span className="text-ok"><IconCheck /> Frais inclus</span></p>
      <div className="grid sm:grid-cols-[auto_1fr] gap-5 sm:gap-7">
        <Thumb media={thumbs.get(p.model.id) ?? null} alt={p.model.name} brandId={p.model.brand_id} seed={p.model.id} form={p.model.form_factor} size={first ? 168 : 120} refurb={p.offer.condition === "reconditionne"} />
        <div>
          <h2 id={`pick-${rank}`} className="display text-2xl sm:text-4xl">
            <Link href={`/telephone/${p.model.id}?go=${p.config.storage_gb}`} className="hover:text-red">{p.model.name}</Link>
          </h2>
          <p className="mt-2 text-[1.05rem]">{p.why}</p>
          <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
            <div><dt className="text-muted">Capacité</dt><dd className="font-bold">{storageLabel(p.config.storage_gb)}</dd></div>
            <div><dt className="text-muted">État</dt><dd className="font-bold">{CONDITION_LABELS[p.offer.condition]}</dd></div>
            <div><dt className="text-muted">Vendeur</dt><dd className="font-bold">{p.offer.seller}{p.offer.platform && <span className="font-normal text-muted"> · {p.offer.platform}</span>}</dd></div>
            <div><dt className="text-muted">Prix total</dt><dd className="font-extrabold text-2xl tabular-nums">{euros(p.total)}</dd></div>
            <div><dt className="text-muted">Marge sous ton budget</dt><dd className="font-extrabold text-2xl tabular-nums text-ok">{euros(p.margin)}</dd></div>
            <div><dt className="text-muted">Prix relevé le</dt><dd>{dateTimeFr(p.offer.checked_at)}</dd></div>
          </dl>
          <div className="max-w-md"><BudgetGauge price={p.total} budget={answers.budget} confirmed /></div>
          <p className="mt-3"><span className="tag border-ok text-ok"><IconCheck /> Dans ton budget, frais inclus</span></p>
          <div className="mt-3"><SecurityLine d={p.security} /></div>
          {answers.keepYears && <p className="text-sm mt-1 text-muted">{keepYearsVerdict(answers.keepYears, p.security).text}</p>}
        </div>
      </div>

      <section className="mt-6" aria-label="Explication">
        <h3 className="display text-lg sm:text-xl text-red">{first ? "Pourquoi ce modèle pour toi ?" : "Ce qu'il apporte par rapport à l'offre précédente"}</h3>
        {!first && (
          <ul className="flex flex-wrap gap-2 mt-2">
            {p.advantages.map((a) => <li key={a} className="tag">+ {a}</li>)}
          </ul>
        )}
        <div className="prose-tight mt-2 text-[1.05rem] leading-relaxed">
          {p.explanation.map((s) => <p key={s}>{s}</p>)}
        </div>
        {p.offerComparison && <p className="mt-3 text-sm border-l-2 border-red pl-3">{p.offerComparison}</p>}
        {market && (
          <p className="mt-3 text-sm text-muted">
            Occasion entre particuliers (cote) :{" "}
            {market.ok ? `${euros(market.median)} médian (${euros(market.p25)}–${euros(market.p75)}), ${market.count} annonces, prix demandés` : `${market.message}.`}
          </p>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <a href={p.offer.url} target="_blank" rel={offerRel()} className="btn btn-primary">
          Voir l&apos;offre chez {p.offer.seller}<span className="sr-only"> (nouvel onglet)</span>
        </a>
        <Link href={`/telephone/${p.model.id}?go=${p.config.storage_gb}`} className="btn btn-ghost">Fiche complète</Link>
      </div>
      <div className="mt-4"><ShopLinks compact brand={p.model.brand_name} name={p.model.name} storageGb={p.config.storage_gb} /></div>
    </article>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const answers = parseAnswers(sp);
  if (!answers) redirect(`/trouver${sp.budget ? `?budget=${encodeURIComponent(String(sp.budget))}` : ""}`);
  const today = new Date();
  const models = candidates();
  const result = recommend(answers, models, today);
  const catalog = catalogSummaries().filter(m => meetsModelRequirements(m, answers)
    && (!answers.minStorage || m.storages.some(g => g >= answers.minStorage!)));
  const pool = result.status === "aucun" ? leadPool(answers, catalog, today) : [];
  const leads = personalizedLeads(answers, today, pool);
  const choices = topChoices(answers, models, today);
  const savings = rangeSavings(answers, models, today, choices);
  // « Haut de gamme uniquement » sans aucun modèle prouvé alors que des offres existent : le dire, proposer d'élargir.
  const noPremium = !choices.length && rangeMode(answers) === "haut-exige" && result.status === "ok" && result.picks.length > 0;
  const before = previousAnswers(answers, sp.rangInitial);
  const notice = !before ? undefined : choices.length
    ? unchangedNotice(answers, choices.map(c => ({ id: c.model.id, norms: c.norms })), topChoices(before, models, today).map(c => c.model))
    : unchangedNotice(answers, leads, personalizedLeads(before, today, pool));
  const brandNames = new Map(brands().map((b) => [b.id, b.name]));
  const eligible = new Set(catalog.map(m => m.id));
  for (const c of choices) eligible.delete(c.model.id);
  for (const m of leads) eligible.delete(m.id);
  const used = choices.length || leads.length || answers.conditions.includes("occasion")
    ? usedMarketOptions(answers.budget, today, o => eligible.has(o.modelId)
        && (!answers.minStorage || o.storageGb >= answers.minStorage)).slice(0, 3)
    : [];
  const q = (patch: Partial<Answers>) => withPatch(answers, patch);

  const condValue = answers.conditions.length === 3 ? "Comparer les trois" : answers.conditions.map((c) => CONDITION_LABELS[c]).join(" + ");
  const refine = [
    answers.minStorage ? `${storageLabel(answers.minStorage)} minimum` : null,
    answers.esim ? "eSIM indispensable" : null,
    answers.needDualSim ? "Double SIM indispensable" : null,
    answers.need5g ? "5G indispensable" : null,
    answers.needWireless ? "Recharge sans fil indispensable" : null,
    answers.needWater ? "Étanche indispensable" : null,
    answers.sizeStrict && answers.size ? "Format indispensable" : null,
    answers.includeBrands?.length ? `Marques : ${answers.includeBrands.map((b) => brandNames.get(b) ?? b).join(", ")}` : null,
    answers.excludeBrands?.length ? `Sauf : ${answers.excludeBrands.map((b) => brandNames.get(b) ?? b).join(", ")}` : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="display text-2xl sm:text-3xl">Ton résultat</h1>
        <div className="flex flex-wrap gap-2">
          <ShareButton title="Mon résultat PickJust" text={choices[0] ? `PickJust me conseille le ${choices[0].model.name}` : undefined} label="Partager mon résultat" />
          <a href="#reponses" className="btn btn-ghost min-h-[44px] text-sm">Modifier mes réponses</a>
        </div>
      </div>
      {choices.length > 0 && <ChoicesSection choices={choices} answers={answers} scales={scales()} thumbs={thumbnails()} today={today} notice={notice} savings={savings} />}
      {noPremium && (
        <section aria-labelledby="aucun-haut" className="rounded-3xl bg-panel border border-line p-6 grid gap-3">
          <h2 id="aucun-haut" className="display text-2xl sm:text-3xl">Aucun haut de gamme prouvé</h2>
          <p className="text-muted">Avec un budget de {euros(answers.budget)} et tes critères, aucune offre ne concerne un modèle dont le haut de gamme est établi par ses performances, sa photo ou sa vidéo. Il existe des offres dans d&apos;autres gammes.</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/resultats?${q({ range: "meilleur" })}`} className="btn btn-primary min-h-[44px] text-sm">Voir le meilleur dans mon budget</Link>
            <a href="#reponses" className="btn btn-ghost min-h-[44px] text-sm">Modifier mes réponses</a>
          </div>
        </section>
      )}
      {leads.length > 0 && <CatalogPicks answers={answers} leads={leads} today={today} notice={notice} />}
      <OccasionAdvice answers={answers} catalog={catalog} picks={choices.length ? choices.map(c => c.model) : leads} used={used} />
      <BudgetAdvice a={answers} models={models} today={today} podium={choices} />
    <div className="mt-12 grid lg:grid-cols-[340px_1fr] gap-8 items-start">
      <aside id="reponses" aria-label="Tes réponses" className="bg-panel border border-line rounded-3xl overflow-hidden lg:sticky lg:top-20 order-2 lg:order-none scroll-mt-24 divide-y divide-line">
        <div className="px-4 pt-4 pb-3 flex items-baseline justify-between gap-3">
          <h2 className="display text-xl">Tes réponses</h2>
          <Link href={`/trouver?${toParams(answers)}`} className="text-sm text-muted underline underline-offset-2 hover:text-text">Refaire le questionnaire</Link>
        </div>
        <form action="/resultats" method="get" className="px-4 py-3 flex flex-wrap items-end gap-2">
          {[...toParams(answers).entries()].filter(([k]) => k !== "budget").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <label className="grid gap-1 flex-1">
            <span className="text-xs uppercase tracking-wider text-muted font-bold">Budget maximum (€)</span>
            <input name="budget" type="text" inputMode="decimal" autoComplete="off" required defaultValue={budgetInput(answers.budget)} className="bg-page border border-line rounded-xl px-3 py-2 font-bold tabular-nums w-full" />
          </label>
          <button className="btn btn-ghost min-h-[42px] px-4 text-sm">Appliquer</button>
        </form>
        <EditRow label="État" value={condValue}>
          {(["neuf", "reconditionne", "occasion"] as Condition[]).map((c) => (
            <Opt key={c} href={q({ conditions: [c] })} on={answers.conditions.length === 1 && answers.conditions[0] === c}>{CONDITION_LABELS[c]}</Opt>
          ))}
          <Opt href={q({ conditions: ["neuf", "reconditionne"] })} on={answers.conditions.join() === "neuf,reconditionne"}>Neuf + reconditionné</Opt>
          <Opt href={q({ conditions: ["neuf", "reconditionne", "occasion"] })} on={answers.conditions.length === 3}>Les trois</Opt>
        </EditRow>
        {[0, 1, 2].filter((k) => k <= answers.priorities.length).map((k) => (
          <EditRow key={k} label={k === 0 ? "Priorité principale" : k === 1 ? "Deuxième priorité" : "Troisième priorité"} value={answers.priorities[k] ? PRIO_SHORT[answers.priorities[k]] : "Aucune"}>
            {k > 0 && <Opt href={q({ priorities: setPriorityAt(answers.priorities, k, null) })} on={!answers.priorities[k]}>Aucune</Opt>}
            {(Object.keys(PRIO_SHORT) as Priority[]).map((p) => {
              const at = answers.priorities.indexOf(p);
              return (
                <Opt key={p} href={q({ priorities: setPriorityAt(answers.priorities, k, p) })} on={answers.priorities[k] === p}>
                  {PRIO_SHORT[p]}{at >= 0 && at !== k && <span className="text-muted font-normal"> · n°{at + 1}<span className="sr-only">, échangée avec ce rang</span></span>}
                </Opt>
              );
            })}
          </EditRow>
        ))}
        <EditRow label="Usages" value={answers.usages?.length ? answers.usages.map((u) => USE_SHORT[u]).join(" · ") : "Aucun"}>
          <span className="w-full text-sm text-muted">Coche ou décoche : les autres réponses sont conservées.</span>
          {(Object.keys(USE_SHORT) as UseCase[]).map((u) => (
            <Opt key={u} href={q({ usages: toggleUsage(answers.usages, u) })} on={!!answers.usages?.includes(u)}>{USE_SHORT[u]}</Opt>
          ))}
        </EditRow>
        <EditRow label="Gamme" value={RANGE_SHORT[answers.range ?? ""]}>
          {(["", "meilleur", "haut", "eco"] as const).map((r) => (
            <Opt key={r || "auto"} href={q({ range: r || null })} on={(answers.range ?? "") === r}>{RANGE_SHORT[r]}</Opt>
          ))}
          <span className="w-full text-sm text-muted">Automatique : haut de gamme privilégié à partir de {euros(PREMIUM_AUTO_FROM)}, sauf si le prix est ta priorité.</span>
        </EditRow>
        <EditRow label="Prix" value={answers.verifiedOnly ? "Prix vérifiés uniquement" : "Vérifiés et à confirmer"}>
          <Opt href={q({ verifiedOnly: false })} on={!answers.verifiedOnly}>Vérifiés et à confirmer</Opt>
          <Opt href={q({ verifiedOnly: true })} on={!!answers.verifiedOnly}>Prix vérifiés uniquement</Opt>
          <span className="w-full text-sm text-muted">Un prix à confirmer a été relevé il y a plus de {OFFER_MAX_AGE_DAYS} jours (30 au plus) : il peut avoir changé.</span>
        </EditRow>
        <EditRow label="Système" value={answers.os === "ios" ? "iPhone uniquement" : answers.os === "android" ? "Android uniquement" : "Peu importe"}>
          <Opt href={q({ os: "ios" })} on={answers.os === "ios"}>iPhone</Opt>
          <Opt href={q({ os: "android" })} on={answers.os === "android"}>Android</Opt>
          <Opt href={q({ os: "any" })} on={answers.os === "any"}>Peu importe</Opt>
        </EditRow>
        <EditRow label="Usage" value={answers.usage === "leger" ? "Léger" : answers.usage === "moyen" ? "Régulier" : answers.usage === "intensif" ? "Intensif" : "Sans préférence"}>
          <Opt href={q({ usage: null })} on={!answers.usage}>Sans préférence</Opt>
          {(["leger", "moyen", "intensif"] as const).map((u) => <Opt key={u} href={q({ usage: u })} on={answers.usage === u}>{u === "leger" ? "Léger" : u === "moyen" ? "Régulier" : "Intensif"}</Opt>)}
        </EditRow>
        <EditRow label="Taille d'écran" value={answers.size === "compact" ? "Compact" : answers.size === "standard" ? "Standard" : answers.size === "grand" ? "Grand écran" : answers.size === "pliable" ? "Pliable" : "Sans préférence"}>
          {([["compact", "Compact"], ["standard", "Standard"], ["grand", "Grand écran"], ["pliable", "Pliable"]] as const).map(([z, l]) => <Opt key={z} href={q({ size: z })} on={answers.size === z}>{l}</Opt>)}
          <Opt href={q({ size: null, sizeStrict: false })} on={!answers.size}>Sans préférence</Opt>
        </EditRow>
        <EditRow label="Pour qui" value={answers.forWho === "enfant" ? "Un enfant ou un ado" : answers.forWho === "senior" ? "Un proche âgé" : "Pour moi"}>
          <Opt href={q({ forWho: null })} on={!answers.forWho}>Pour moi</Opt>
          <Opt href={q({ forWho: "enfant" })} on={answers.forWho === "enfant"}>Un enfant ou un ado</Opt>
          <Opt href={q({ forWho: "senior" })} on={answers.forWho === "senior"}>Un proche âgé</Opt>
        </EditRow>
        <EditRow label="Le garder" value={answers.keepYears ? `${answers.keepYears} an${answers.keepYears > 1 ? "s" : ""}` : "Sans préférence"}>
          <Opt href={q({ keepYears: null })} on={!answers.keepYears}>Sans préférence</Opt>
          {[1, 2, 3, 4, 5, 6].map((y) => <Opt key={y} href={q({ keepYears: y })} on={answers.keepYears === y}>{y} an{y > 1 ? "s" : ""}</Opt>)}
        </EditRow>
        <EditRow label="Affiner" value={refine.length ? refine.join(" · ") : "Aucun critère"}>
          <span className="w-full text-sm text-muted">Stockage minimum</span>
          {[null, 128, 256, 512].map((g) => <Opt key={String(g)} href={q({ minStorage: g })} on={(answers.minStorage ?? null) === g}>{g ? storageLabel(g) : "Sans préférence"}</Opt>)}
          <span className="w-full text-sm text-muted mt-2">Double SIM</span>
          <Opt href={q({ needDualSim: true })} on={!!answers.needDualSim}>Indispensable</Opt>
          <Opt href={q({ needDualSim: false })} on={!answers.needDualSim}>Peu importe</Opt>
          <span className="w-full text-sm text-muted mt-2">eSIM</span>
          <Opt href={q({ esim: true })} on={!!answers.esim}>Indispensable</Opt>
          <Opt href={q({ esim: false })} on={!answers.esim}>Peu importe</Opt>
          <span className="w-full text-sm text-muted mt-2">Réseau</span>
          <Opt href={q({ need5g: true })} on={!!answers.need5g}>5G indispensable</Opt>
          <Opt href={q({ need5g: false })} on={!answers.need5g}>4G acceptée</Opt>
          <span className="w-full text-sm text-muted mt-2">Recharge sans fil</span>
          <Opt href={q({ needWireless: true })} on={!!answers.needWireless}>Indispensable</Opt>
          <Opt href={q({ needWireless: false })} on={!answers.needWireless}>Peu importe</Opt>
          <span className="w-full text-sm text-muted mt-2">Étanchéité</span>
          <Opt href={q({ needWater: true })} on={!!answers.needWater}>Indispensable</Opt>
          <Opt href={q({ needWater: false })} on={!answers.needWater}>Peu importe</Opt>
          {answers.size && <>
            <span className="w-full text-sm text-muted mt-2">Format</span>
            <Opt href={q({ sizeStrict: true })} on={!!answers.sizeStrict}>Indispensable</Opt>
            <Opt href={q({ sizeStrict: false })} on={!answers.sizeStrict}>Simple préférence</Opt>
          </>}
          <Link href={`/trouver?${toParams(answers)}`} className="w-full text-sm underline mt-2">Choisir des marques…</Link>
        </EditRow>
      </aside>

      <div className="grid gap-8 min-w-0 order-1 lg:order-none">
        {result.status === "ok" ? (
          <details className="group bg-panel/40 border border-line" open={choices.length === 0}>
            <summary className="cursor-pointer px-5 py-4 font-bold min-h-[52px] flex items-center justify-between gap-3">
              <span>Voir le détail et toutes les offres ({result.funnel.confirmee + result.funnel.a_verifier})</span>
              <span aria-hidden className="text-red group-open:rotate-180 transition-transform">▾</span>
            </summary>
            <div className="grid gap-8 p-4 sm:p-5 pt-0">
            <p className="text-muted">
              {result.admissibleModels} modèle{result.admissibleModels > 1 ? "s" : ""} distinct{result.admissibleModels > 1 ? "s" : ""} pour tes critères ·{" "}
              {result.funnel.confirmee} offre{result.funnel.confirmee > 1 ? "s" : ""} frais inclus · {result.funnel.a_verifier} offre
              {result.funnel.a_verifier > 1 ? "s" : ""} à vérifier. Classement selon {PRIORITY_LABELS[answers.priorities[0]]}
              {answers.priorities[1] ? `, puis ${PRIORITY_LABELS[answers.priorities[1]]}` : ""}.
            </p>
            {result.picks.length > 0 && (
              <section aria-labelledby="confirmees" className="grid gap-6">
                <h2 id="confirmees" className="display text-2xl sm:text-3xl">
                  Dans ton budget, <span className="text-red">frais inclus</span>
                </h2>
                {result.picks.map((p, i) => (
                  <PickCard key={p.offer.id} p={p} rank={i} today={today} answers={answers} />
                ))}
                {result.picks.length > 1 && (
                  <Link href={`/comparer?ids=${result.picks.map((p) => `${p.model.id}:${p.config.storage_gb}:${p.offer.condition}`).join(",")}&${toParams(answers)}`} className="btn btn-secondary justify-self-start">
                    Comparer ces {result.picks.length} modèles
                  </Link>
                )}
              </section>
            )}
            {result.toVerify.length > 0 && (
              <section aria-labelledby="averifier" className="grid gap-4">
                <h2 id="averifier" className="display text-2xl sm:text-3xl">
                  {result.picks.length ? (
                    <>
                      Prix sous ton budget · <span className="text-red">frais à vérifier</span>
                    </>
                  ) : (
                    <>
                      Des offres à vérifier pour ton budget de <span className="text-red">{euros(answers.budget)}</span>
                    </>
                  )}
                </h2>
                <p className="text-muted max-w-3xl">
                  Leur prix affiché respecte ton plafond, mais le vendeur ne publie pas tous ses frais (livraison calculée au panier, par exemple). Vérifie le
                  total chez le vendeur avant d&apos;acheter.
                </p>
                <ul className="grid md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-4">
                  {result.toVerify.map((v) => (
                    <VerifyOfferCard key={v.offer.id} v={v} />
                  ))}
                </ul>
              </section>
            )}
            </div>
          </details>
        ) : (
          <WhereToLook hasLeads={leads.length > 0} answers={answers} result={result} brandName={(id) => brandNames.get(id) ?? id} q={q} />
        )}
        {(() => {
          const g = [...GUIDE_BUDGETS].reverse().find((b) => b <= answers.budget) ?? GUIDE_BUDGETS[0];
          return (
            <p className="text-sm">
              Envie de voir le meilleur par usage ?{" "}
              <Link href={`/meilleurs-smartphones/${g}`} className="underline">Notre sélection des meilleurs smartphones à {euros(g)}</Link>
            </p>
          );
        })()}
        {!choices.length && !leads.length && <ElsewhereSection catalog={catalog} answers={answers} general={result.status === "ok"} />}
        <FunnelDetails f={result.funnel} />
        <DataFreshness />
      </div>
    </div>
    </div>
  );
}

function VerifyOfferCard({ v }: { v: VerifyCard }) {
  const thumbs = thumbnails();
  const capacity = v.config.storage_gb === 0 ? "Capacité à choisir chez le vendeur (prix de départ affiché)" : storageLabel(v.config.storage_gb);
  return (
    <li className="bg-panel rounded-3xl hover:border-text/30 transition-colors flex flex-col">
      <div className="grid grid-cols-[104px_1fr] gap-4 p-4">
        <Thumb media={thumbs.get(v.model.id) ?? null} alt={v.model.name} brandId={v.model.brand_id} seed={v.model.id} form={v.model.form_factor} size={104} refurb={v.offer.condition === "reconditionne"} />
        <div className="min-w-0">
          <h3 className="font-extrabold text-xl leading-tight">
            <Link href={`/telephone/${v.model.id}${v.config.storage_gb ? `?go=${v.config.storage_gb}` : ""}`} className="hover:text-red">
              {v.model.name}
            </Link>
          </h3>
          <p className="text-sm text-muted mt-1">
            {capacity} · {CONDITION_LABELS[v.offer.condition]} · {v.offer.seller}
          </p>
          <div className="mt-2"><PriceTag offer={v.offer} budget={v.shownPrice + v.headroom} size="lg" /></div>
          <BudgetGauge price={v.shownPrice} budget={v.shownPrice + v.headroom} confirmed={false} />
        </div>
      </div>
      <div className="px-4 pb-4 flex flex-col gap-2 text-sm flex-1">
        <p>{v.why}</p>
        {v.toCheck.includes("capacite") && (
          <p className="text-muted">Prix « à partir de » publié sans capacité : vérifie la capacité correspondant à ce prix chez le vendeur.</p>
        )}
        {v.offer.shipping_note && <p className="text-xs text-muted">{v.offer.shipping_note}.</p>}
        <p className="text-xs text-muted">
          Source : {sourceLabel((v.offer as { source?: string }).source)} · prix relevé le {dateTimeFr(v.offer.checked_at)}
          {v.offer.variant_check === "ok" ? " · prix et capacité retrouvés sur la page du vendeur" : ""}
        </p>
        <a href={v.offer.url} target="_blank" rel={offerRel()} className="btn btn-ghost mt-auto min-h-[48px] text-sm">
          Vérifier chez {v.offer.seller} <IconExternal /><span className="sr-only"> {v.offer.seller}, nouvel onglet</span>
        </a>
      </div>
    </li>
  );
}

const FUNNEL_LABELS: [keyof Funnel, string][] = [
  ["confirmee", "dans ton budget, frais inclus"],
  ["a_verifier", "sous ton budget, frais à vérifier"],
  ["hors_budget", "au-dessus de ton budget"],
  ["systeme", "écartées : système non choisi"],
  ["etat", "écartées : état non choisi"],
  ["stockage", "écartées : stockage insuffisant ou capacité non précisée"],
  ["esim", "écartées : eSIM non confirmée"],
  ["net5g", "écartées : 5G non prouvée"],
  ["marques", "écartées : filtre de marques"],
  ["perime", `écartées : prix relevé il y a plus de ${OFFER_MAX_AGE_DAYS} jours`],
  ["indisponible", "écartées : indisponibles ou en rupture"],
  ["variante", "écartées : prix ou capacité absents de la page vendeur"],
  ["demo", "écartées : données de démonstration"],
];

function FunnelDetails({ f }: { f: Funnel }) {
  return (
    <details className="bg-panel rounded-3xl">
      <summary className="cursor-pointer px-4 py-3 min-h-[48px] font-semibold">Comment ces résultats ont été établis ({f.total} offres relevées)</summary>
      <ul className="px-4 pb-4 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
        {FUNNEL_LABELS.filter(([k]) => f[k] > 0).map(([k, l]) => (
          <li key={k} className="flex justify-between gap-3 border-b border-line py-1">
            <span className="text-muted">{l}</span>
            <strong className="tabular-nums">{f[k]}</strong>
          </li>
        ))}
      </ul>
    </details>
  );
}

function DataFreshness() {
  const syncs = merchantSyncs();
  return (
    <div className="text-xs text-muted grid gap-1">
      <p>
        Offres retenues : en vente, relevées il y a moins de {OFFER_MAX_AGE_DAYS} jours, capacité exacte. « Frais inclus » seulement si tous les frais sont connus.
        Une cote d&apos;occasion n&apos;est jamais présentée comme une offre. Aucun vendeur ne paie pour son classement (<Link href="/classement" className="underline">critères de classement</Link>).{" "}
        <Link href="/couverture" className="underline">
          Sources et méthode
        </Link>
        .
      </p>
      <p>
        Derniers relevés réussis :{" "}
        {syncs.map((x, i) => (
          <span key={x.source}>
            {i > 0 && " · "}
            {x.source} {x.lastOk ? dateTimeFr(x.lastOk) : "aucun relevé réussi"}
            {x.lastFailed && <span className="text-warn"> (dernière tentative en échec{x.lastOk ? ", relevé précédent conservé" : ""})</span>}
          </span>
        ))}
      </p>
    </div>
  );
}

/**
 * Modèles du catalogue qui respectent les critères mais dont le prix n'est pas vérifié ici (rupture, prix « à partir de »,
 * prix ancien) : leur dernier prix connu passe sous le budget. Ils ne sont pas classés comme des offres ; on renvoie vers
 * les vendeurs pour vérifier. Plus un lien de recherche générale pour les marques sans aucun prix relevé.
 */
function ElsewhereSection({ answers, general, catalog }: { answers: Answers; general: boolean; catalog: ReturnType<typeof catalogSummaries> }) {
  const thumbs = thumbnails();
  const models = catalog
    .filter((m) => m.minNew === null && m.minRefurb === null && m.priceNote && m.priceNote.price <= answers.budget)
    .sort((a, b) => (b.priceNote!.price - a.priceNote!.price))
    .slice(0, 4);
  const os = answers.os === "ios" ? "iPhone" : answers.os === "android" ? "smartphone Android" : "smartphone";
  const generalUrl = shopLinks("", `${os} moins de ${answers.budget} €`)[0].url;
  if (!models.length && !general) return null;
  return (
    <section aria-labelledby="ailleurs-res" className="grid gap-4">
      <div>
        <h2 id="ailleurs-res" className="display text-xl sm:text-2xl">À regarder aussi</h2>
        <p className="text-sm text-muted mt-1 max-w-3xl">
        Ces modèles correspondent à ton système, mais PickJust n&apos;a pas de prix vérifié aujourd&apos;hui (rupture, prix « à partir de »,
        prix ancien). Leur dernier prix connu passe sous ton budget : vérifie-le chez les vendeurs.
        </p>
      </div>
      {models.length > 0 && (
        <ul className="grid md:grid-cols-2 gap-4">
          {models.map((m) => (
            <li key={m.id} className="bg-panel/70 border border-line rounded-3xl p-4 grid grid-cols-[88px_1fr] gap-4">
              <Thumb media={thumbs.get(m.id) ?? null} alt={m.name} brandId={m.brand_id} seed={m.id} form={m.form_factor} size={88} />
              <div className="min-w-0">
                <h3 className="font-extrabold text-lg leading-tight"><Link href={`/telephone/${m.id}`} className="hover:text-red">{m.name}</Link></h3>
                <p className="mt-1.5"><span className="rounded-full bg-panel-2 px-2.5 py-1 text-xs font-semibold text-muted">
                  {m.priceNote!.kind === "rupture" ? `En rupture chez ${m.priceNote!.seller}` : m.priceNote!.kind === "depart" ? "Prix « à partir de » seulement" : "Prix à actualiser"}</span>
                </p>
                <p className="text-xs text-muted mt-1.5">Dernier prix relevé : <span className="tabular-nums">{euros(m.priceNote!.price)}</span></p>
                <div className="mt-2"><ShopLinks compact title="Voir les prix" brand={m.brand_name} name={m.name} /></div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {general && <p className="text-sm text-muted rounded-2xl border border-line px-4 py-3">
        D&apos;autres marques (OPPO, vivo, HONOR, OnePlus…) n&apos;ont pas encore de prix sur PickJust :{" "}
        <a href={generalUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline font-semibold text-text hover:opacity-80">
          voir les {os === "iPhone" ? "iPhone" : "smartphones"} à moins de {euros(answers.budget)} sur Google Shopping <IconExternal />
        </a>
        <span className="text-muted"> (lien neutre, sans affiliation).</span>
      </p>}
    </section>
  );
}

function OccasionAdvice({ answers, catalog, picks, used }: {
  answers: Answers;
  catalog: ReturnType<typeof catalogSummaries>;
  picks: { id: string; name: string; brand_name: string; brand_id: string; release_date?: string | null }[];
  used: ReturnType<typeof usedMarketOptions>;
}) {
  if (!picks.length && !used.length) return null;
  const alreadyUsed = answers.conditions.includes("occasion");
  // Exemple de recherche demandé pour ce budget, sans lui attribuer un prix de marché.
  // Le N°1 est déjà proposé en neuf ou reconditionné : d'occasion, on vise la gamme au-dessus, jamais le même modèle.
  const shown = new Set(picks.map(p => p.id));
  const up = picks[0] ? stepUpModel(picks[0], catalog, shown) : null;
  const example = answers.budget >= 350 && answers.budget <= 400
    ? catalog.find(m => m.name === "iPhone 14" && m.brand_id === "apple" && !shown.has(m.id)) : undefined;
  const target = up?.model ?? example;
  const search = target && usedLinks(target.brand_name, target.name, answers.minStorage, answers.budget).find(l => l.id === "leboncoin");
  return (
    <details className="my-6 rounded-3xl border border-line bg-panel px-5 sm:px-6">
      <summary className="cursor-pointer py-5 font-bold">
        {alreadyUsed ? "Acheter d’occasion sur Leboncoin" : "Et si tu regardais l’occasion ?"}{" "}
        <span className="text-sm font-normal text-muted">Un modèle plus puissant peut entrer dans tes {euros(answers.budget)}.</span>
      </summary>
      <div className="pb-5 text-sm grid gap-3">
        <p>Un ancien haut de gamme peut offrir plus de puissance pour le même budget. En contrepartie, la batterie peut être usée et le suivi logiciel plus court.</p>
        <p className="text-muted">Sur Leboncoin, regarde qui vend. Entre particuliers, la <a className="underline" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F11094">garantie légale de conformité</a> ne s’applique pas. Demande la facture, vérifie l’état de la batterie et teste le téléphone avant de payer.</p>
        {up && picks[0] && <p>Le {picks[0].name} t’est déjà proposé plus haut, en neuf ou reconditionné. D’occasion, vise plutôt {up.why === "suivante" ? "sa génération suivante" : "sa version supérieure"}, le {up.model.name}, si une annonce passe sous tes {euros(answers.budget)}.</p>}
        {target && search && (
          <div>
            <a className="btn btn-ghost min-h-[44px] text-sm !whitespace-normal" href={search.url} target="_blank" rel="noopener noreferrer nofollow">
              Chercher le {target.name} sur Leboncoin <IconExternal />
            </a>
            <p className="mt-2 text-xs text-muted">Recherche plafonnée à {euros(answers.budget)}. Aucune annonce vérifiée par PickJust. Vérifie le prix total avec les frais.</p>
          </div>
        )}
        {!alreadyUsed && <Link className="underline min-h-[44px] py-3" href={`/resultats?${withPatch(answers, { conditions: [...answers.conditions, "occasion"] })}`}>Inclure l’occasion dans mes résultats</Link>}
        <UsedMarketSection budget={answers.budget} options={used} />
      </div>
    </details>
  );
}

function leadPool(a: Answers, catalog: ReturnType<typeof catalogSummaries>, today: Date) {
  const pub = publicationSecurity();
  return catalogLeads(catalog, a, Infinity, today).map(m => ({
    ...m, support: displaySupportFor(m.id, pub), reviews: pressReviewsFor(m.id),
    measured: specMap(specsFor(m.id), "mesure"),
  }));
}

function personalizedLeads(a: Answers, today: Date, pool: ReturnType<typeof leadPool>) {
  return rankProfiles(pool, a, today).slice(0, 3);
}

function CatalogPicks({ answers, leads, today, notice }: { answers: Answers; leads: ReturnType<typeof personalizedLeads>; today: Date; notice?: string }) {
  const segments = segmentsForBudget(answers.budget);
  const older = leads.some(m => {
    const seg = segmentOf(m.specs);
    return seg && !segments.includes(seg);
  });
  const conditions = older ? answers.conditions.filter(c => c !== "neuf") : answers.conditions;
  return (
    <section aria-labelledby="pistes" className="mb-10">
      <p className="eyebrow">Budget maximum · {euros(answers.budget)}</p>
      <h2 id="pistes" className="display text-3xl sm:text-4xl mt-2">
        {leads.length === 1 ? "Notre piste" : <>Nos <span className="text-red">{leads.length} pistes</span></>} pour toi
      </h2>
      <p className="mt-3 text-muted max-w-3xl">
        {`Aucune offre vérifiée à ${euros(answers.budget)} ou moins ne correspond à ta recherche. `}
        {older ? "Voici des modèles plus anciens à rechercher en seconde main. Vérifie la santé de la batterie et les mises à jour restantes." :
          "Ces modèles respectent tes critères obligatoires. « Haut de gamme » n’est indiqué que s’il est prouvé par leurs performances, leur photo ou leur vidéo."}
        <strong className="text-text"> Leur prix reste à vérifier : ce sont des pistes, sans classement.</strong>
        {answers.priorities.includes("prix") && " Sans tarif connu, impossible de les comparer sur le prix."}
      </p>
      <div className="mt-4"><Priorities a={answers} notice={notice} /></div>
      <GamingAdvice a={answers} models={leads} unpriced />
      <Podium count={leads.length} unranked>
        {leads.map((m, i) => {
          const screen = m.specs.screen_in;
          const links = [
            ...shopLinks(m.brand_name, m.name).filter((l) => conditions.includes("neuf") && (l.id === "google" || l.id === "idealo")),
            ...usedLinks(m.brand_name, m.name, answers.minStorage, answers.budget).filter((l) =>
              conditions.includes(l.id === "backmarket" ? "reconditionne" : "occasion")),
          ];
          return (
            <PodiumCard key={m.id} count={leads.length} index={i} model={m} unranked>
              <Link href={`/telephone/${m.id}`} tabIndex={-1} aria-hidden className="pj-product block mx-auto overflow-hidden rounded-2xl w-[144px] aspect-[4/5]">
                <PhoneVisual visual={cardVisual(m.thumb, m.form_factor, m.brand_id, m.id)} alt={m.name} className="w-full h-full" stage bare caption={false} eager />
              </Link>
              <div className="pj-pick-head">
                <h3 className="font-extrabold text-2xl leading-tight">
                  <Link href={`/telephone/${m.id}`} className="hover:underline">{m.name}</Link>
                </h3>
                <p className="text-sm text-muted mt-1">
                  {[galaxyRange(m)?.label ?? RANGE_LABEL[rangeEvidence(m, today).level], typeof screen === "number" && screen.toLocaleString("fr-FR") + "″"].filter(Boolean).join(" · ")}
                </p>
                <span className="tag text-muted mt-2">Prix à vérifier</span>
              </div>
              <Tradeoffs a={answers} model={m} norms={m.norms} today={today} unpriced best={bestNorms(leads)} />
              <Link href={`/telephone/${m.id}`} className="btn btn-ghost mt-auto min-h-[44px] text-sm">Voir la fiche<span className="sr-only"> du {m.name}</span></Link>
              <details className="border-t border-line">
                <summary className="cursor-pointer pt-3 min-h-[44px] text-sm font-semibold">
                  Vérifier le prix<span className="sr-only"> du {m.name}</span> chez les vendeurs
                </summary>
                {links.map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer nofollow"
                    className="block text-sm py-3 hover:underline">
                    {l.label} <IconExternal /><span className="sr-only"> (nouvel onglet)</span>
                  </a>
                ))}
              </details>
            </PodiumCard>
          );
        })}
      </Podium>
      <Link href="/catalogue" className="inline-block mt-4 text-sm font-bold hover:underline">
        Voir tout le catalogue <IconNext />
      </Link>
    </section>
  );
}

function WhereToLook({ answers, result, brandName, q, hasLeads }: {
  answers: Answers;
  result: Extract<Result, { status: "aucun" }>;
  brandName: (id: string) => string;
  q: (patch: Partial<Answers>) => string;
  hasLeads: boolean;
}) {
  const links = budgetSearchLinks(answers, brandName);
  const budgetBlock = result.blockers.find((b) => b.criterion === "budget");
  const others = result.blockers.filter((b) => b.criterion !== "budget");
  return (
    <section aria-labelledby="ou-chercher" className="bg-panel border border-line rounded-3xl p-5 sm:p-6">
      <h2 id="ou-chercher" className="display text-xl sm:text-2xl">
        {hasLeads ? "Élargir ta recherche" : `Aucune offre vérifiée à ${euros(answers.budget)} ou moins pour tes critères`}
      </h2>
      {result.reason === "donnees" ? (
        <p className="text-muted mt-2">PickJust n’a pas encore assez de prix récents pour cette recherche.</p>
      ) : budgetBlock && <p className="text-muted mt-2">{budgetBlock.message}</p>}
        {others.length > 0 && (
          <ul className="mt-6 grid gap-3">
            {others.map((b) => (
              <li key={b.criterion} className="border-l-4 border-red pl-4">
                <p className="font-semibold">{b.message}</p>
                {b.suggestion && (
                  <Link href={`/resultats?${q(b.suggestion.patch)}`} className="btn btn-ghost mt-2 min-h-[44px] text-sm">{b.suggestion.label}</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      {links.length > 0 && (
        <details open={!hasLeads} className="mt-4">
          <summary className="cursor-pointer font-semibold min-h-[44px] py-2">Recherches générales chez les vendeurs</summary>
          <p className="text-sm text-muted">Le budget est appliqué quand le site le permet. PickJust ne touche aucune commission sur ces liens.</p>
          <ul className="grid sm:grid-cols-2 gap-3 mt-6">
            {links.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow"
                  className="card-link group flex flex-col justify-between h-full min-h-[84px] bg-panel-2 rounded-2xl px-5 py-4">
                  <span className="font-bold text-lg group-hover:text-red transition-colors">{l.label} <IconExternal /><span className="sr-only"> (nouvel onglet)</span></span>
                  <span className="text-sm text-muted mt-1">{l.hint}</span>
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
