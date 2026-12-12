import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { parseAnswers, toParams, withPatch } from "@/lib/answers";
import { CONDITION_LABELS, OFFER_MAX_AGE_DAYS, PRIORITY_LABELS, recommend, topChoices, type Answers, type Condition, type Funnel, type Priority, type Recommendation, type Result, type VerifyCard } from "@/lib/engine";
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
import { shopLinks } from "@/lib/shop-links";
import { budgetSearchLinks, catalogLeads } from "@/lib/pistes";
import { SEGMENT_LABELS, segmentOf } from "@/lib/chips";
import { keepYearsVerdict } from "@/lib/support";
import { ShareButton } from "@/components/ShareButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ton résultat", robots: { index: false, follow: true } };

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
      {on && <span aria-hidden>✓ </span>}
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
      <p className="tag mb-4"><span className="text-ok">✓ Frais inclus</span></p>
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
          <p className="mt-3"><span className="tag border-ok text-ok">✓ Dans ton budget, frais inclus</span></p>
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
  const choices = topChoices(answers, models, today);
  const brandNames = new Map(brands().map((b) => [b.id, b.name]));
  // Cote d'occasion : seulement si l'occasion ou le reconditionné est accepté, ou si aucune offre vérifiée ne convient.
  const chosen = new Set(choices.map((c) => c.model.id));
  const used = answers.conditions.some((c) => c !== "neuf") || choices.length === 0
    ? usedMarketOptions(answers.budget, today, (o) =>
        !chosen.has(o.modelId) && (answers.os === "ios" ? o.os === "ios" : answers.os === "android" ? o.os !== "ios" : true)
        && (!answers.minStorage || o.storageGb >= answers.minStorage)
        && (!answers.includeBrands?.length || answers.includeBrands.some((b) => brandNames.get(b) === o.brand))
        && !answers.excludeBrands?.some((b) => brandNames.get(b) === o.brand)).slice(0, 6)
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
      {choices.length > 0 && <ChoicesSection choices={choices} answers={answers} scales={scales()} thumbs={thumbnails()} today={today} usedIphones={used.some((o) => o.os === "ios") ? [] : usedIphoneModels()} />}
      <UsedMarketSection budget={answers.budget} options={used} />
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
        <EditRow label="Priorité principale" value={PRIO_SHORT[answers.priorities[0]]}>
          {(Object.keys(PRIO_SHORT) as Priority[]).map((p) => (
            <Opt key={p} href={q({ priorities: [p, ...answers.priorities.slice(1).filter((x) => x !== p)] })} on={answers.priorities[0] === p}>{PRIO_SHORT[p]}</Opt>
          ))}
        </EditRow>
        <EditRow label="Seconde priorité" value={answers.priorities[1] ? PRIO_SHORT[answers.priorities[1]] : "Aucune"}>
          <Opt href={q({ priorities: [answers.priorities[0]] })} on={!answers.priorities[1]}>Aucune</Opt>
          {(Object.keys(PRIO_SHORT) as Priority[]).filter((p) => p !== answers.priorities[0]).map((p) => (
            <Opt key={p} href={q({ priorities: [answers.priorities[0], p] })} on={answers.priorities[1] === p}>{PRIO_SHORT[p]}</Opt>
          ))}
        </EditRow>
        <EditRow label="Système" value={answers.os === "ios" ? "iPhone uniquement" : answers.os === "android" ? "Android uniquement" : answers.osPref === "ios" ? "Plutôt iPhone" : answers.osPref === "android" ? "Plutôt Android" : "Peu importe"}>
          <Opt href={q({ os: "ios" })} on={answers.os === "ios"}>iPhone</Opt>
          <Opt href={q({ os: "android" })} on={answers.os === "android"}>Android</Opt>
          <Opt href={q({ os: "any", osPref: "ios" })} on={answers.os === "any" && answers.osPref === "ios"}>Plutôt iPhone</Opt>
          <Opt href={q({ os: "any", osPref: "android" })} on={answers.os === "any" && answers.osPref === "android"}>Plutôt Android</Opt>
          <Opt href={q({ os: "any", osPref: null })} on={answers.os === "any" && !answers.osPref}>Peu importe</Opt>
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
                  <Link href={`/comparer?ids=${result.picks.map((p) => `${p.model.id}:${p.config.storage_gb}`).join(",")}`} className="btn btn-secondary justify-self-start">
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
          <WhereToLook answers={answers} result={result} brandName={(id) => brandNames.get(id) ?? id} q={q} />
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
        <ElsewhereSection answers={answers} general={result.status === "ok"} />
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
          Vérifier chez {v.offer.seller} ↗<span className="sr-only"> {v.offer.seller}, nouvel onglet</span>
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
            {x.source} {x.lastOk ? dateTimeFr(x.lastOk) : "jamais"}
            {x.lastFailed && <span className="text-warn"> (dernière tentative en échec, relevé précédent conservé)</span>}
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
function ElsewhereSection({ answers, general }: { answers: Answers; general: boolean }) {
  const thumbs = thumbnails();
  const models = catalogSummaries()
    .filter((m) => m.minNew === null && m.minRefurb === null && m.priceNote && m.priceNote.price <= answers.budget)
    .filter((m) => answers.os === "any" || m.os === answers.os)
    .filter((m) => !answers.includeBrands?.length || answers.includeBrands.includes(m.brand_id))
    .filter((m) => !answers.excludeBrands?.includes(m.brand_id))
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
          voir les {os === "iPhone" ? "iPhone" : "smartphones"} à moins de {euros(answers.budget)} sur Google Shopping ↗
        </a>
        <span className="text-muted"> (lien neutre, sans affiliation).</span>
      </p>}
    </section>
  );
}

/** iPhone « classiques » récents (hors Pro, Plus, Air) du catalogue, du plus ancien au plus récent : les plus abordables en occasion. */
function usedIphoneModels(): string[] {
  return catalogSummaries()
    .filter((m) => m.brand_id === "apple" && /^iPhone \d+e?$/.test(m.name) && (m.release_date ?? "") >= "2023")
    .sort((a, b) => (a.release_date ?? "").localeCompare(b.release_date ?? ""))
    .slice(0, 3)
    .map((m) => m.name);
}

/**
 * Aucune offre vérifiée ne convient : au lieu d'un écran vide, où chercher. Recherches déjà filtrées sur le budget,
 * puis des modèles du catalogue de la gamme correspondante. Aucun prix n'est attribué à un modèle sans relevé.
 */
function WhereToLook({ answers, result, brandName, q }: {
  answers: Answers;
  result: Extract<Result, { status: "aucun" }>;
  brandName: (id: string) => string;
  q: (patch: Partial<Answers>) => string;
}) {
  const links = budgetSearchLinks(answers, brandName);
  const thumbs = thumbnails();
  const leads = catalogLeads(catalogSummaries(), answers);
  const budgetBlock = result.blockers.find((b) => b.criterion === "budget");
  const others = result.blockers.filter((b) => b.criterion !== "budget");
  return (
    <section aria-labelledby="ou-chercher" className="grid gap-6">
      <div className="pj-card !transform-none p-6 sm:p-8">
        <p className="eyebrow">Ton budget : {euros(answers.budget)}</p>
        <h2 id="ou-chercher" className="display text-3xl sm:text-4xl mt-2">
          Pas encore d&apos;offre vérifiée sous {euros(answers.budget)}, <span className="pj-fade-text">mais voici où chercher.</span>
        </h2>
        <p className="text-muted mt-3 max-w-3xl">
          {result.reason === "donnees"
            ? "PickJust n'a pas encore assez de prix récents pour cette recherche. "
            : budgetBlock ? `${budgetBlock.message} ` : ""}
          Ces recherches s&apos;ouvrent chez les vendeurs, déjà réglées sur ton budget quand le site le permet. Liens neutres : PickJust ne touche rien.
        </p>
        {links.length > 0 && (
          <ul className="grid sm:grid-cols-2 gap-3 mt-6">
            {links.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow"
                  className="card-link group flex flex-col justify-between h-full min-h-[84px] bg-panel-2 rounded-2xl px-5 py-4">
                  <span className="font-bold text-lg group-hover:text-red transition-colors">{l.label} <span aria-hidden>↗</span><span className="sr-only"> (nouvel onglet)</span></span>
                  <span className="text-sm text-muted mt-1">{l.hint}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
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
      </div>

      {leads.length > 0 && (
        <div className="grid gap-4">
          <div>
            <h3 className="display text-xl sm:text-2xl">Des pistes dans le catalogue</h3>
            <p className="text-sm text-muted mt-1 max-w-3xl">
              Modèles de la gamme qui correspond à ton budget (classés d&apos;après leur puce) et qui respectent tes critères.
              PickJust n&apos;a pas encore relevé leur prix : compare-le chez les vendeurs avant d&apos;acheter.
            </p>
          </div>
          <ul className="grid md:grid-cols-2 gap-4">
            {leads.map((m) => {
              const seg = segmentOf(m.specs);
              return (
                <li key={m.id} className="bg-panel/70 border border-line rounded-3xl p-4 grid grid-cols-[88px_1fr] gap-4">
                  <Thumb media={thumbs.get(m.id) ?? null} alt={m.name} brandId={m.brand_id} seed={m.id} form={m.form_factor} size={88} />
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-lg leading-tight"><Link href={`/telephone/${m.id}`} className="hover:text-red">{m.name}</Link></h4>
                    <p className="mt-1.5 flex flex-wrap gap-1.5">
                      {seg && <span className="rounded-full bg-panel-2 px-2.5 py-1 text-xs font-semibold">{SEGMENT_LABELS[seg]}</span>}
                      <span className="rounded-full bg-panel-2 px-2.5 py-1 text-xs font-semibold text-muted">Prix non relevé par PickJust</span>
                    </p>
                    <div className="mt-2"><ShopLinks compact title="Voir les prix" brand={m.brand_name} name={m.name} /></div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Link href={`/catalogue?segment=${answers.budget < 400 ? "entree" : "milieu"}`} className="link-arrow text-sm font-semibold justify-self-start">
            Tous les modèles {answers.budget < 400 ? "d'entrée" : "de milieu"} de gamme du catalogue
          </Link>
        </div>
      )}
    </section>
  );
}
