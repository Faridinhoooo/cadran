import {Favorite} from "@/components/StudioControls";
import Link from "next/link";
import type { Answers, Choice } from "@/lib/engine";
import { CONDITION_LABELS, waterDigit } from "@/lib/engine";
import { dateFr, euros, storageLabel } from "@/lib/format";
import { CHIP_LEVELS, percentileBelow, position, type Scales } from "@/lib/scales";
import { normalizeChip } from "@/lib/chips";
import { securityDeadline, keepYearsVerdict } from "@/lib/support";
import { PhoneVisual } from "@/components/PhoneVisual";
import { cardVisual } from "@/lib/visual";
import { ShopLinks } from "@/components/ShopLinks";
import { usedLinks } from "@/lib/shop-links";
import type { MediaRow, UsedMarketOption } from "@/lib/queries";
import { explainChoices } from "@/lib/explain";
import { toParams } from "@/lib/answers";
import { PriceTag } from "@/components/PriceTag";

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
function profileNotes(c: Choice, answers: Answers, s: Scales, today: Date): string[] {
  const sp = c.model.specs;
  const out: string[] = [];
  const mah = num(sp.battery_mah), score = num(sp.chip_score), inch = num(sp.screen_in);
  if (answers.usage === "intensif" && (score !== null || mah !== null)) {
    const bits = [score !== null ? `une puce plus puissante que ${percentileBelow(score, s.chip.values)} % des modèles` : null, mah !== null && !answers.priorities.includes("autonomie") ? `une batterie de ${mah.toLocaleString("fr-FR")} mAh (plus grande que ${percentileBelow(mah, s.battery.values)} % des modèles)` : null].filter(Boolean);
    out.push(`Pour ton usage intensif : ${bits.join(" et ")}.`);
  } else if (answers.usage === "leger") {
    out.push("Pour un usage léger, inutile de payer une puissance que tu n'utiliserais pas : il couvre tes besoins.");
  }
  if (answers.size && inch !== null) {
    const ok = answers.size === "compact" ? inch <= 6.3 : answers.size === "grand" ? inch >= 6.7 : inch >= 6.3 && inch < 6.7;
    out.push(ok ? `Écran de ${dec(inch)}″ : la taille ${answers.size === "compact" ? "compacte" : answers.size === "grand" ? "grand écran" : "standard"} que tu cherches.`
      : `Écran de ${dec(inch)}″ : un peu hors de la taille souhaitée, mais c'est le meilleur compromis pour le reste.`);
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
  if (answers.keepYears && answers.priorities[0] !== "longevite") out.push(keepYearsVerdict(answers.keepYears, securityDeadline(c.model.support, today)).text);
  if (c.total !== null) {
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

/** Aucun iPhone vérifié dans le budget : renvoi mis en avant vers le reconditionné et l'occasion, filtrés sur le budget. */
function UsedIphoneOption({ budget, models }: { budget: number; models: string[] }) {
  return (
    <aside aria-labelledby="option-iphone" className="rounded-3xl border border-line bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="option-iphone" className="display text-xl sm:text-2xl">Un iPhone en reconditionné ou d&apos;occasion&nbsp;?</h3>
        <span className="tag text-muted">Jusqu&apos;à {euros(budget)}</span>
      </div>
      <p className="text-sm text-muted mt-1 max-w-3xl">
        PickJust n&apos;a pas encore de prix vérifié pour un iPhone sous {euros(budget)}. En reconditionné (garanti) ou d&apos;occasion,
        ces modèles entrent souvent dans ton budget : les recherches ci-dessous sont déjà filtrées.
      </p>
      <ul className="grid sm:grid-cols-3 gap-3 mt-4">
        {models.map((name) => (
          <li key={name} className="bg-panel-2 rounded-2xl p-4 grid gap-2">
            <p className="font-extrabold text-lg">{name}</p>
            <UsedLinks brand="Apple" name={name} budget={budget} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted mt-3">Prix non vérifiés par PickJust. Vérifie l&apos;état de la batterie, la garantie et que l&apos;iPhone n&apos;est pas bloqué (iCloud) avant d&apos;acheter.</p>
    </aside>
  );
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
        Reconditionné sur Back Market ↗<span className="sr-only"> (nouvel onglet)</span>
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
  const game = num(sp.chip_gaming), score = num(sp.chip_score), hz = num(sp.refresh_hz), mah = num(sp.battery_mah), g = num(sp.weight_g), inch = num(sp.screen_in);
  return [
    answers.priorities[0] === "jeux" && game !== null ? `Jeux ${game}/100` : score !== null ? `Puissance ${score}/100` : null,
    inch !== null ? `${dec(inch)}″${hz ? ` · ${hz} Hz` : ""}` : null,
    mah !== null ? `${mah.toLocaleString("fr-FR")} mAh` : null,
    g !== null ? `${g} g` : null,
  ].filter((x): x is string => !!x);
}

export function ChoicesSection({ choices, answers, scales, thumbs, today, usedIphones = [] }: { choices: Choice[]; answers: Answers; scales: Scales; thumbs: Map<string, MediaRow>; today: Date; usedIphones?: string[] }) {
  const lowest=Math.min(...choices.map(c=>c.total??Infinity));
  const ex = explainChoices(choices, answers, today);
  return (
    <section aria-labelledby="choix" className="grid gap-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="choix" className="display text-2xl sm:text-4xl">
            {choices.length > 1 ? <>Nos <span className="text-red">{choices.length} choix</span> pour toi</> : <>Notre choix pour toi</>}
          </h2>
          {choices.length > 1 ? (
            <Link href={compareHref(choices, answers)} className="btn btn-ghost min-h-[44px] text-sm">Comparer mes {choices.length} choix</Link>
          ) : choices.length === 1 ? (
            <Link href={ficheHref(choices[0])} className="btn btn-ghost min-h-[44px] text-sm">Voir sa fiche</Link>
          ) : null}
        </div>
        <div className="mt-2 text-muted"><ProfileSummary answers={answers} /></div>
        {ex.shared && <p className="mt-2 text-sm text-muted"><span className="font-semibold text-text">Point commun :</span> {ex.shared}</p>}
      </div>
      <ol className={`grid gap-5 items-stretch ${choices.length === 3 ? "lg:grid-cols-[1fr_1.22fr_1fr]" : choices.length === 2 ? "lg:grid-cols-[1.15fr_1fr]" : "max-w-xl"}`}>
        {choices.map((c, i) => {
          const sp = c.model.specs;
          const first = i === 0;
          const margin=c.total!==null?Math.round((answers.budget-c.total)*100)/100:null;
          const role=first?"Notre meilleur choix":c.total===lowest && choices.every(v=>v.total!==null) && lowest<(choices[0].total??Infinity)?"Le prix le plus bas":c.diversity?"Option "+(c.diversity==="ios"?"iPhone":"Android"):"Autre option";
          const chip = normalizeChip(sp.chip) ?? (typeof sp.chip === "string" ? sp.chip : null);
          const tier = num(sp.chip_tier);
          const score = num(sp.chip_score);
          const ram = c.config.ram_gb ?? num(sp.ram_gb);
          const mah = num(sp.battery_mah);
          // Titre, « Voir la fiche » et lien vendeur mènent à la même configuration (capacité et état).
          const href = ficheHref(c);
          const item = ex.items[i];
          const chips = highlights(c, answers);
          // Podium : N°2 à gauche, N°1 au centre (plus haut), N°3 à droite.
          const order = choices.length === 3 ? (first ? "lg:order-2" : i === 1 ? "lg:order-1 lg:mt-12" : "lg:order-3 lg:mt-12") : first ? "" : "lg:mt-12";
          return (
            <li key={c.model.id} data-brand={c.model.brand_id} className={`pj-pick relative rounded-3xl border flex flex-col ${order} ${first ? "pj-best" : ""}`}>
              <div className={`grid gap-4 ${first ? "p-5 sm:p-6" : "p-5"}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="pj-rank"><span>{first?"★":i+1}</span>{role}</p>
                  <Favorite compact id={c.model.id} name={c.model.name}/>
                </div>

                <Link href={href} tabIndex={-1} aria-hidden className={`pj-product block mx-auto overflow-hidden rounded-2xl ${first ? "w-[166px] sm:w-[178px]" : "w-[144px]"} aspect-[4/5]`}>
                  <PhoneVisual visual={cardVisual(thumbs.get(c.model.id) ?? null, c.model.form_factor, c.model.brand_id, c.model.id)} alt={c.model.name} stage bare caption refurb={c.offer.condition === "reconditionne"} className="w-full h-full" />
                </Link>

                <div className="text-center">
                  <h3 className={`leading-tight ${first ? "display text-3xl sm:text-4xl" : "font-extrabold text-2xl"}`}><Link href={href} className="hover:underline">{c.model.name}</Link></h3>
                  <p className="text-sm text-muted mt-1">{c.config.storage_gb ? storageLabel(c.config.storage_gb) : "Capacité à vérifier"} · {CONDITION_LABELS[c.offer.condition]}</p>
                  <div className="mt-2 flex justify-center"><PriceTag offer={c.offer} budget={answers.budget} size={first ? "xl" : "lg"} /></div>
                  {margin!==null && margin>0 && <p className="pj-margin">{euros(margin)} sous ton budget</p>}
                </div>

                {chips.length > 0 && (
                  <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Repères">
                    {chips.map((x) => <li key={x} className="rounded-full bg-panel-2 px-2.5 py-1 text-xs font-semibold text-muted tabular-nums">{x}</li>)}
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
                  {item.tradeoff && <p className="pj-limit"><strong>Compromis</strong> · {item.tradeoff}</p>}
                  {(item.versus||item.press||item.limit)&&<details className="pj-reasons"><summary>Pourquoi ce classement ?</summary><ul className="grid gap-1.5 text-sm text-muted leading-snug">
                    {item.versus && <li><span className="font-semibold text-text/80">{first ? "Face au N°2" : "Face au N°1"} · </span>{item.versus}</li>}
                    {item.press && <li><span className="font-semibold text-text/80">Tests publiés · </span>{item.press.replace(/^Avis des tests \(\d+\)\s*:\s*/, "")}</li>}
                  </ul>
                  {item.limit && <p className="text-xs text-muted leading-snug">{item.limit}</p>}</details>}
                </div>

                <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  <a href={c.offer.url} target="_blank" rel="noopener noreferrer" className={`btn ${first ? "btn-primary" : "btn-ghost"} min-h-[44px] text-sm !whitespace-normal text-center`}>
                    {c.total !== null ? `Voir l'offre chez ${c.offer.seller}` : `Vérifier chez ${c.offer.seller}`}<span className="sr-only"> ({storageLabel(c.config.storage_gb)}, nouvel onglet)</span>
                  </a>
                  <Link href={href} className="btn btn-ghost min-h-[44px] text-sm">Voir la fiche</Link>
                  {c.offer.condition === "neuf" && (
                    <div className="rounded-2xl bg-panel-2 p-3 mt-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted mb-2">Moins cher en reconditionné ou d&apos;occasion</p>
                      <UsedLinks brand={c.model.brand_name} name={c.model.name} storage={c.config.storage_gb || null} budget={answers.budget} />
                    </div>
                  )}
                </div>
              </div>

              <details className="group mx-5 mb-4 mt-auto border-t border-line pt-3">
                <summary className="cursor-pointer list-none min-h-[44px] flex items-center justify-between text-sm font-semibold text-muted hover:text-text">
                  Voir les détails <span aria-hidden className="group-open:rotate-180 transition-transform">▾</span>
                </summary>
                {(() => {
                  const notes = profileNotes(c, answers, scales, today);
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
            </li>
          );
        })}
      </ol>
      {answers.os !== "android" && !choices.some((c) => c.model.os === "ios") && usedIphones.length > 0 && (
        <UsedIphoneOption budget={answers.budget} models={usedIphones} />
      )}
      <p className="text-xs text-muted">
        Jauges : position du modèle entre le moins et le plus performant des smartphones du catalogue PickJust (hors téléphones gaming).
        Puissance : indice PickJust de 0 à 100, calculé d&apos;après les scores AnTuTu publiés par des tests gratuits (garumax, 91mobiles), avec un indice jeux séparé tiré de la partie graphique. Batterie : capacité annoncée par le fabricant, pas une mesure d&apos;autonomie.
      </p>
    </section>
  );
}
