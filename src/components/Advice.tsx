import { IconExternal } from "@/components/Icons";
import { testNotes } from "@/lib/test-notes";
import Link from "next/link";
import { gamingLevel, mostlyLight } from "@/lib/gaming";
import { budgetOptions } from "@/lib/advice";
import { withPatch } from "@/lib/answers";
import { MEANINGFUL_GAP } from "@/lib/explain";
import { CONDITION_LABELS, formatMatches, PRIORITY_LABELS, video4k60, type Answers, type CandidateModel, type Priority, type TechnicalEntry } from "@/lib/engine";
import { dateFr, euros, storageLabel } from "@/lib/format";
import { galaxyRange } from "@/lib/galaxy";
import type { Choice } from "@/lib/engine";
import { keepYearsVerdict, securityDeadline, untilPhrase } from "@/lib/support";
import { le, upgradeGains } from "@/lib/explain";

function labels(list: Priority[]) {
  return new Intl.ListFormat("fr").format(list.map(p => PRIORITY_LABELS[p]));
}

export function Priorities({ a, notice }: { a: Answers; notice?: string }) {
  const others = a.priorities.slice(1);
  return (
    <div className="flex flex-wrap gap-2 items-center text-sm mb-5">
      <span className="font-semibold mr-1">Tu privilégies {PRIORITY_LABELS[a.priorities[0]]}.</span>
      {a.preferZoom && <span className="tag">Zoom optique privilégié</span>}
      {a.preferOis && <span className="tag">Stabilisation optique privilégiée</span>}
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

/** Meilleure valeur de chaque critère parmi une sélection (échelle fixe) : repère pour « En retrait ». */
export function bestNorms(list: { norms?: Partial<Record<Priority, number | null>> }[]): Partial<Record<Priority, number>> {
  const out: Partial<Record<Priority, number>> = {};
  for (const c of list) for (const [p, v] of Object.entries(c.norms ?? {}) as [Priority, number | null][]) if (v != null) out[p] = Math.max(out[p] ?? -Infinity, v);
  return out;
}

export function Tradeoffs({ a, model, norms, today, unpriced = false, best }: {
  a: Answers; model: TechnicalEntry["model"] & { id: string }; norms?: Partial<Record<Priority, number | null>>; today: Date; unpriced?: boolean;
  /** Meilleures valeurs de la sélection affichée : « En retrait » = nettement derrière le meilleur (MEANINGFUL_GAP). */
  best?: Partial<Record<Priority, number>>;
}) {
  const priorities = a.priorities.filter(p => p !== "prix" && !(p === "longevite" && a.keepYears));
  const unknown = priorities.filter(p => p !== "jeux" && norms?.[p] == null);
  const weak = priorities.filter(p => norms?.[p] != null && best?.[p] !== undefined && best[p]! - norms[p]! >= MEANINGFUL_GAP);
  const security = a.keepYears && keepYearsVerdict(a.keepYears, securityDeadline(model.support, today));
  const size = a.size && !a.sizeStrict && !formatMatches(model, a.size);
  const known = typeof model.specs.screen_in === "number" || a.size === "pliable";
  const notes = testNotes(model.id, priorities);
  const facts = unpriced ? [...new Set(priorities.map(p => evidence(p, model.specs)).filter(Boolean))] : [];
  const points = [
    facts.length && facts.join(" · "),
    weak.length && `En retrait sur ${labels(weak)} face au meilleur de cette sélection.`,
    unknown.length && `Données insuffisantes pour évaluer ${labels(unknown)}.`,
    size && (known ? "Format différent de ta préférence." : "Taille d’écran à confirmer."),
    security && security.text,
  ].filter((x): x is string => typeof x === "string");
  return <>
    {a.priorities.includes("jeux") && <GamingDetails specs={model.specs} />}
    {notes.length > 0 && <details className="text-sm leading-relaxed">
      <summary className="cursor-pointer font-semibold py-2">Ce que montrent les tests</summary>
      {notes.map(note => <p key={note.topic + note.url} className="mb-2 text-muted">
        {note.text} <a className="underline" href={note.url} target="_blank" rel="noopener noreferrer">{note.source} <IconExternal /></a>
      </p>)}
    </details>}
    {points.length > 0 && <ul className="grid gap-1.5 text-sm leading-relaxed text-muted border-l-2 border-current pl-3">
    {points.map(point => <li key={point}>{point}</li>)}
    </ul>}
  </>;
}

export function BudgetAdvice({ a, models, today, podium }: { a: Answers; models: CandidateModel[]; today: Date; podium?: Choice[] }) {
  const simulation = budgetOptions(a, models, today, podium);
  if (!simulation) return null;
  const { base, options, max, hasMore } = simulation;
  return (
    <details className="my-6 rounded-3xl bg-panel border border-line px-5 sm:px-6">
      <summary className="cursor-pointer py-5 font-bold">Faut-il ajouter {max - a.budget > 50 ? "50 ou 100" : "50"} € à ton budget ?</summary>
      {base && <p className="text-sm mb-3">
        Ton n° 1 · <strong>{base.model.name}</strong> · {CONDITION_LABELS[base.offer.condition]} · {euros(base.total ?? base.shown)}
        {base.total === null ? " (total à confirmer)" : " frais inclus"}
      </p>}
      {!options.length ? <p className="mt-2 text-muted">
        {hasMore ? "Avec les offres et les données disponibles, on ne peut pas justifier ce supplément pour tes priorités." :
          "Aucune offre supplémentaire avec un prix total vérifié dans cette tranche."}
        {base?.total === null && " Vérifie d’abord les frais du premier choix."}
      </p> : <>
        {!base && <p className="text-muted mt-2">Ces offres dépassent ton plafond. Le prix des pistes du catalogue reste à vérifier.</p>}
        <div className="grid gap-4 mt-4 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
          {options.map(({ budget, next, gains, losses, unknown, security }) => {
            const g = base ? upgradeGains(next, base, today, a.priorities[0]) : null;
            const plain = !!g && g.gains.length > 0;
            return (
            <div key={budget} className="bg-panel-2 rounded-2xl p-4 grid gap-2 text-sm">
              <p className="font-bold text-base">{next.model.name} · {storageLabel(next.config.storage_gb)} · {CONDITION_LABELS[next.offer.condition]}</p>
              <p><strong>{euros(next.total)} frais inclus</strong> chez <a href={next.offer.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{next.offer.seller} <IconExternal /></a> · relevé le {dateFr(next.offer.checked_at)}</p>
              <p>{base ? <>{euros(next.total - (base.total ?? base.shown))} de plus que ton N°1, soit {euros(next.total - a.budget)} au-dessus de ton budget.</> : <>{euros(next.total - a.budget)} au-dessus de ton budget.</>}</p>
              {plain && <p><strong>Ce que tu gagnes</strong> face {le(base!.model.name).replace(/^le /, "au ").replace(/^l'/, "à l'")} : {new Intl.ListFormat("fr").format(g!.gains)}.</p>}
              {plain && !!g!.losses.length && <p><strong>Ce que tu perds</strong> : {new Intl.ListFormat("fr").format(g!.losses)}.</p>}
              {base && galaxyRange(base.model)?.family === "S" && galaxyRange(next.model)?.family === "A" &&
                <p>Tu passes de la gamme Galaxy S à la gamme Galaxy A. Le prix plus élevé ne garantit pas de meilleures performances.</p>}
              {!plain && !!gains.length && <p>Mieux placé que le {base.model.name} pour {labels(gains)}.</p>}
              {!plain && !!losses.length && <p>Moins bien placé que le {base.model.name} pour {labels(losses)}.</p>}
              {[...gains, ...losses].includes("longevite") && <p className="text-muted">
                Correctifs de sécurité annoncés {untilPhrase(securityDeadline(next.model.support, today))} pour le {next.model.name},
                {" "}{untilPhrase(securityDeadline(base.model.support, today))} pour le {base.model.name}.
              </p>}
              {!plain && !!unknown.length && <p>Comparaison impossible pour {labels(unknown)}.</p>}
              {security && <p>{security.text}</p>}
              <Link prefetch={false} href={`/resultats?${withPatch(a, { budget })}`} className="btn btn-ghost min-h-[44px] justify-self-start">Voir les choix à {euros(budget)}</Link>
            </div>
          );})}
        </div>
      </>}
      <p className="text-xs text-muted mt-3 pb-5">Prix relevés chez les vendeurs suivis par PickJust. D’autres boutiques peuvent proposer moins cher. Ton budget reste inchangé.</p>
    </details>
  );
}
