import Link from "next/link";
import type { Answers, Choice } from "@/lib/engine";
import { CONDITION_LABELS, waterDigit } from "@/lib/engine";
import { euros, storageLabel } from "@/lib/format";
import { CHIP_LEVELS, percentileBelow, position, type Scales } from "@/lib/scales";
import { normalizeChip } from "@/lib/chips";
import { securityDeadline, keepYearsVerdict } from "@/lib/support";
import { Thumb } from "@/components/ui";
import { ShopLinks } from "@/components/ShopLinks";
import { usedLinks } from "@/lib/shop-links";
import type { MediaRow } from "@/lib/queries";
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

/** Aucun iPhone vérifié dans le budget alors que la personne hésite : renvoi vers l'occasion, filtré sur le budget. */
function UsedIphoneOption({ budget, models }: { budget: number; models: string[] }) {
  return (
    <aside aria-labelledby="option-iphone" className="bg-panel rounded-3xl p-5 sm:p-6">
      <h3 id="option-iphone" className="display text-xl">Et en iPhone&nbsp;?</h3>
      <p className="text-sm text-muted mt-1 max-w-3xl">
        Aucun iPhone neuf ou reconditionné n&apos;a de prix vérifié sous {euros(budget)} chez les vendeurs suivis par PickJust.
        En occasion, ces modèles peuvent entrer dans ton budget : les liens ci-dessous sont déjà filtrés jusqu&apos;à {euros(budget)}.
      </p>
      <ul className="grid sm:grid-cols-3 gap-3 mt-4">
        {models.map((name) => (
          <li key={name} className="bg-panel-2 rounded-2xl p-4">
            <p className="font-extrabold">{name}</p>
            <p className="text-sm mt-2 flex flex-wrap gap-x-3 gap-y-1">
              {usedLinks("Apple", name, null, budget).map((l) => (
                <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold underline underline-offset-2 hover:text-red">
                  {l.label} ↗<span className="sr-only"> (nouvel onglet)</span>
                </a>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted mt-3">Prix non vérifiés par PickJust. Vérifie l&apos;état de la batterie, la garantie et que l&apos;iPhone n&apos;est pas bloqué (iCloud) avant d&apos;acheter.</p>
    </aside>
  );
}

export function ChoicesSection({ choices, answers, scales, thumbs, today, usedIphones = [] }: { choices: Choice[]; answers: Answers; scales: Scales; thumbs: Map<string, MediaRow>; today: Date; usedIphones?: string[] }) {
  const ex = explainChoices(choices, answers, today);
  return (
    <section aria-labelledby="choix" className="grid gap-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="choix" className="display text-2xl sm:text-4xl">
            {choices.length > 1 ? <>Nos <span className="text-red">{choices.length} choix</span> pour toi</> : <>Notre choix pour toi</>}
          </h2>
          {choices.length > 1 ? (
            <Link href={compareHref(choices, answers)} className="btn btn-primary min-h-[44px] text-sm">Comparer mes {choices.length} choix</Link>
          ) : choices.length === 1 ? (
            <Link href={ficheHref(choices[0])} className="btn btn-primary min-h-[44px] text-sm">Voir sa fiche</Link>
          ) : null}
        </div>
        <div className="mt-2"><ProfileSummary answers={answers} /></div>
        {ex.shared && <p className="mt-2 text-sm"><span className="font-semibold">Point commun :</span> {ex.shared}</p>}
      </div>
      <ol className="grid gap-5 lg:grid-cols-[1.2fr_1fr_1fr] items-stretch">
        {choices.map((c, i) => {
          const sp = c.model.specs;
          const chip = normalizeChip(sp.chip) ?? (typeof sp.chip === "string" ? sp.chip : null);
          const tier = num(sp.chip_tier);
          const score = num(sp.chip_score);
          const ram = c.config.ram_gb ?? num(sp.ram_gb);
          const mah = num(sp.battery_mah);
          // Titre, « Voir la fiche » et lien vendeur mènent à la même configuration (capacité et état).
          const href = ficheHref(c);
          return (
            <li key={c.model.id} className={`relative border cut flex flex-col ${i === 0 ? "border-red border-2 bg-page shadow-[0_24px_60px_-28px_rgba(224,34,44,0.45)]" : "bg-panel border-transparent"}`}>
              {i === 0 && (
                <p className="bg-red text-white text-center text-xs font-extrabold uppercase tracking-widest py-1.5">★ Notre meilleur choix pour toi</p>
              )}
              <div className="p-4 pb-0 flex items-center justify-between gap-2">
                <span className={`display text-lg ${i === 0 ? "text-red" : "text-muted"}`}>
                  {i === 0 ? "N°1" : `N°${i + 1}`}
                  {c.diversity && <span className="ml-2 align-middle tag text-[10px] text-text">Option {c.diversity === "ios" ? "iPhone" : "Android"}</span>}
                </span>
                <span className="text-xs text-muted">Vendu par {c.offer.seller}</span>
              </div>
              <div className={`p-4 grid ${i === 0 ? "grid-cols-[112px_1fr]" : "grid-cols-[88px_1fr]"} gap-4 items-center`}>
                <Thumb media={thumbs.get(c.model.id) ?? null} alt={c.model.name} form={c.model.form_factor} size={i === 0 ? 112 : 88} refurb={c.offer.condition === "reconditionne"} />
                <div className="min-w-0">
                  <h3 className={`font-extrabold leading-tight ${i === 0 ? "text-2xl" : "text-xl"}`}>
                    <Link href={href} className="hover:text-red">{c.model.name}</Link>
                  </h3>
                  <p className="text-sm text-muted mt-0.5">
                    {c.config.storage_gb ? storageLabel(c.config.storage_gb) : "Capacité à vérifier"} · {CONDITION_LABELS[c.offer.condition]}
                  </p>
                  <div className="mt-1"><PriceTag offer={c.offer} budget={answers.budget} size={i === 0 ? "xl" : "lg"} /></div>
                </div>
              </div>

              <div className="px-4 pb-4 grid gap-1.5" aria-label="Pourquoi ce choix">
                {c.diversity && (
                  <p className="text-xs font-semibold text-muted">
                    Tu hésites entre iPhone et Android : voici le meilleur {c.diversity === "ios" ? "iPhone" : "Android"} dans ton budget
                    {c.otherCondition ? `, en ${c.offer.condition === "occasion" ? "occasion" : "reconditionné"} (un état que tu n'avais pas coché)` : ""}.
                  </p>
                )}
                <p className={`font-semibold leading-snug ${i === 0 ? "text-[1.05rem]" : ""}`}>{ex.items[i].lead}</p>
                {ex.items[i].versus && <p className="text-sm leading-snug">{ex.items[i].versus}</p>}
                {ex.items[i].press && <p className="text-sm leading-snug">{ex.items[i].press}</p>}
                {ex.items[i].tradeoff && <p className="text-sm leading-snug"><span className="font-semibold">Compromis :</span> {ex.items[i].tradeoff}</p>}
                {ex.items[i].limit && <p className="text-xs text-muted leading-snug">{ex.items[i].limit}</p>}
              </div>

              <div className="px-4 mt-auto flex flex-wrap gap-2">
                <a href={c.offer.url} target="_blank" rel="noopener noreferrer" className={`btn ${i === 0 ? "btn-primary" : "btn-ghost"} min-h-[44px] text-sm`}>
                  {c.total !== null ? `Voir l'offre chez ${c.offer.seller}` : `Vérifier chez ${c.offer.seller}`}<span className="sr-only"> ({storageLabel(c.config.storage_gb)}, nouvel onglet)</span>
                </a>
                <Link href={href} className="btn btn-ghost min-h-[44px] text-sm">Voir la fiche</Link>
              </div>

              <details className="group m-4 mb-4 border-t border-line pt-3">
                <summary className="cursor-pointer list-none min-h-[44px] flex items-center justify-between text-sm font-semibold">
                  Voir les détails <span aria-hidden className="text-red group-open:rotate-180 transition-transform">▾</span>
                </summary>
                {(() => {
                  const notes = profileNotes(c, answers, scales, today);
                  return notes.length ? (
                    <div className="mt-2 border-l-2 border-red pl-3">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-red">Pour ton profil</p>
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
                  <div className="grid grid-cols-2 gap-3">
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
      {answers.os === "any" && !choices.some((c) => c.model.os === "ios") && usedIphones.length > 0 && (
        <UsedIphoneOption budget={answers.budget} models={usedIphones} />
      )}
      <p className="text-xs text-muted">
        Jauges : position du modèle entre le moins et le plus performant des smartphones du catalogue PickJust (hors téléphones gaming).
        Puissance : indice PickJust de 0 à 100, calculé d&apos;après les scores AnTuTu publiés par des tests gratuits (garumax, 91mobiles), avec un indice jeux séparé tiré de la partie graphique. Batterie : capacité annoncée par le fabricant, pas une mesure d&apos;autonomie.
      </p>
    </section>
  );
}
