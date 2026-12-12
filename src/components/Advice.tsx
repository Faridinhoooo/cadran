import Link from "next/link";
import { gamingLevel, mostlyLight } from "@/lib/gaming";
import { budgetOptions } from "@/lib/advice";
import { withPatch } from "@/lib/answers";
import { CONDITION_LABELS, formatMatches, PRIORITY_LABELS, video4k60, type Answers, type CandidateModel, type Priority, type TechnicalEntry } from "@/lib/engine";
import { euros } from "@/lib/format";
import { keepYearsVerdict, securityDeadline } from "@/lib/support";

function labels(list: Priority[]) {
  return new Intl.ListFormat("fr").format(list.map(p => PRIORITY_LABELS[p]));
}

export function Priorities({ a, notice }: { a: Answers; notice?: string }) {
  const others = a.priorities.slice(1);
  return (
    <div className="flex flex-wrap gap-2 items-center text-sm mb-5">
      <span className="font-semibold mr-1">Tu privilégies {PRIORITY_LABELS[a.priorities[0]]}.</span>
      {others.map((p, i) => (
        <Link key={p} prefetch={false} scroll={false}
          href={`/resultats?${withPatch(a, { priorities: [p, ...a.priorities.filter(x => x !== p)] })}&rangInitial=${i + 2}`}
          className="btn btn-ghost text-sm min-h-[44px]">
          Prioriser {PRIORITY_LABELS[p]}
        </Link>
      ))}
      {notice && <p role="status" className="w-full mt-1 text-muted leading-relaxed"><strong className="text-text">Même classement.</strong> {notice}</p>}
    </div>
  );
}

export function GamingAdvice({ a, models, unpriced = false }: {
  a: Answers; models: { specs: Record<string, unknown> }[]; unpriced?: boolean;
}) {
  if (!a.priorities.includes("jeux") || !mostlyLight(models)) return null;
  const state = a.conditions.length === 1 ? { neuf: "en neuf", occasion: "d’occasion", reconditionne: "en reconditionné" }[a.conditions[0]] : "";
  return (
    <aside className="my-4 rounded-2xl bg-panel-2 border border-line p-4 text-sm leading-relaxed">
      <h3 className="font-bold text-base">Quels jeux avec un budget de {euros(a.budget)}{state && " " + state} ?</h3>
      <p className="mt-1 text-muted">
        {models.length === 1 ? "Ce modèle convient" : "La plupart des modèles de cette sélection conviennent"} surtout aux vidéos, aux réseaux sociaux et aux jeux légers.
        {" "}Pour les jeux 3D, commence avec les graphismes au minimum. Les titres exigeants risquent de saccader même avec ces réglages.
      </p>
      {a.priorities[0] === "jeux" && <p className="mt-2">Pour départager {unpriced ? "ces pistes" : "ces offres"}, on a donné la priorité au jeu en tenant compte de tes autres réponses.</p>}
    </aside>
  );
}

function GamingDetails({ specs }: { specs: Record<string, unknown> }) {
  const level = gamingLevel(specs.chip_gaming);
  if (!level) return <p className="text-sm text-muted">Performances en jeu à confirmer. Indice graphique indisponible.</p>;
  return (
    <details className="text-sm mb-2">
      <summary className="cursor-pointer font-semibold py-2">{level.label}<span className="sr-only"> · Détails techniques</span></summary>
      <p className="text-muted leading-relaxed pb-2">
        Indice graphique PickJust · {level.score}/100{typeof specs.chip === "string" && ` · ${specs.chip}`}.
        {" "}Ce repère compare les puces à partir de résultats graphiques AnTuTu mesurés ou estimés. La fluidité dépend aussi du jeu, des réglages et de la chauffe.
      </p>
    </details>
  );
}

function evidence(p: Priority, s: Record<string, unknown>) {
  switch (p) {
    case "fluidite":
      if (typeof s.chip_score === "number") return `Puissance de la puce · ${s.chip_score}/100`;
      return typeof s.chip_tier === "number" ? `Niveau de la puce · ${s.chip_tier}/5` : null;
    case "photo": case "video":
      if (p === "video" && video4k60(s)) return "Vidéo 4K à 60 images/s";
      if (p === "photo" && typeof s.optical_zoom === "number" && s.optical_zoom > 1) return `Zoom optique ×${s.optical_zoom}`;
      return s.ois === true ? "Stabilisation optique" : s.ois === false ? "Sans stabilisation optique" : null;
    case "autonomie": return typeof s.battery_mah === "number" ? `Batterie de ${s.battery_mah.toLocaleString("fr-FR")} mAh` : null;
    case "ecran": return typeof s.refresh_hz === "number" ? `Écran ${s.refresh_hz} Hz` : null;
    case "resistance": return typeof s.ip === "string" ? `Protection ${s.ip}` : null;
    case "une_main": return typeof s.width_mm === "number" ? `Largeur de ${s.width_mm.toLocaleString("fr-FR")} mm` : null;
    default: return null;
  }
}

export function Tradeoffs({ a, model, norms, today, unpriced = false }: {
  a: Answers; model: TechnicalEntry["model"]; norms?: Partial<Record<Priority, number | null>>; today: Date; unpriced?: boolean;
}) {
  const priorities = a.priorities.filter(p => p !== "prix" && !(p === "longevite" && a.keepYears));
  const unknown = priorities.filter(p => p !== "jeux" && norms?.[p] == null);
  const weak = priorities.filter(p => (norms?.[p] ?? 1) < 0.5);
  const security = a.keepYears && keepYearsVerdict(a.keepYears, securityDeadline(model.support, today));
  const size = a.size && !a.sizeStrict && !formatMatches(model, a.size);
  const known = typeof model.specs.screen_in === "number" || a.size === "pliable";
  const facts = unpriced ? [...new Set(priorities.map(p => evidence(p, model.specs)).filter(Boolean))] : [];
  const points = [
    facts.length && facts.join(" · "),
    weak.length && `En retrait sur ${labels(weak)} parmi les ${unpriced ? "modèles de cette gamme" : "offres retenues"}.`,
    unknown.length && `Données insuffisantes pour évaluer ${labels(unknown)}.`,
    size && (known ? "Format différent de ta préférence." : "Taille d’écran à confirmer."),
    security && security.text,
  ].filter((x): x is string => typeof x === "string");
  return <>
    {a.priorities.includes("jeux") && <GamingDetails specs={model.specs} />}
    {points.length > 0 && <ul className="grid gap-1.5 text-sm leading-relaxed text-muted border-l-2 border-current pl-3">
    {points.map(point => <li key={point}>{point}</li>)}
    </ul>}
  </>;
}

export function BudgetAdvice({ a, models, today }: { a: Answers; models: CandidateModel[]; today: Date }) {
  const simulation = budgetOptions(a, models, today);
  if (!simulation) return null;
  const { base, options, max, hasMore } = simulation;
  return (
    <details className="my-6 rounded-3xl bg-panel border border-line px-5 sm:px-6">
      <summary className="cursor-pointer py-5 font-bold">Que gagnerais-tu avec {max - a.budget > 50 ? "50 ou 100" : "50"} € de plus ?</summary>
      {!options.length ? <p className="mt-2 text-muted">
        {hasMore ? "Le recalcul ne fait pas ressortir de meilleur choix sur tes priorités pour ce supplément." :
          "Aucune offre vérifiée supplémentaire avec tes critères dans cette tranche de prix."} Tu peux garder ton budget de {euros(a.budget)}.
      </p> : <>
        <p className="text-muted mt-2">{base
          ? `Comparaison avec le ${base.model.name} à ${euros(base.total)}, d’après les caractéristiques disponibles.`
          : "Ces offres vérifiées dépassent ton plafond. Tes autres critères restent identiques."}</p>
        <div className="grid gap-4 mt-4 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
          {options.map(({ budget, next, gains, losses, unknown, security }) => (
            <div key={budget} className="bg-panel-2 rounded-2xl p-4 grid gap-2 text-sm">
              <p className="font-bold text-base">{next.model.name} · {euros(next.total)} · {CONDITION_LABELS[next.offer.condition]}</p>
              <p>{euros(next.total - a.budget)} au-dessus de ton plafond, frais inclus.</p>
              {!!gains.length && <p>Mieux classé pour {labels(gains)}.</p>}
              {!!losses.length && <p>En retrait sur {labels(losses)}.</p>}
              {!!unknown.length && <p>Comparaison impossible pour {labels(unknown)}.</p>}
              {security && <p>{security.text}</p>}
              <Link prefetch={false} href={`/resultats?${withPatch(a, { budget })}`} className="btn btn-ghost min-h-[44px] justify-self-start">Explorer à {euros(budget)}</Link>
            </div>
          ))}
        </div>
      </>}
      <p className="text-xs text-muted mt-3 pb-5">Simulation par paliers de 50 € sur les offres vérifiées, frais inclus. Ton budget reste inchangé.</p>
    </details>
  );
}
