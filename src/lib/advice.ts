import { admissibleEntries, scoreEntries, topChoices, rawMetric, type Answers, type CandidateModel, type Priority, type TechnicalEntry } from "./engine";
import { BUDGET_MAX } from "./money";
import { keepYearsVerdict, securityDeadline } from "./support";
import { PRIORITY_LABELS } from "./engine";

// Le bouton place un critère en tête en conservant l’ordre des autres.
export function previousAnswers(a: Answers, position: unknown): Answers | null {
  if (position !== "2" && position !== "3") return null;
  const index = Number(position) - 1;
  if (index >= a.priorities.length) return null;
  const [selected, ...priorities] = a.priorities;
  priorities.splice(index, 0, selected);
  return { ...a, priorities };
}

type RankedPhone = { id: string; norms?: Partial<Record<Priority, number | null>> };

export function unchangedNotice(a: Answers, current: RankedPhone[], previous: RankedPhone[]) {
  if (!current.length || current.length !== previous.length || current.some((m, i) => m.id !== previous[i].id)) return;
  if (current.length === 1) return "Le même modèle reste en tête avec ta nouvelle priorité.";
  for (const p of a.priorities) {
    if (p === "prix") continue;
    const value = current[0].norms?.[p];
    if (current.every(m => m.norms?.[p] === value)) {
      return p === "photo" ? "Les données photo disponibles ne permettent pas de départager ces modèles."
        : `Les données disponibles sur ${PRIORITY_LABELS[p]} ne permettent pas de départager ces modèles.`;
    }
  }
  return "Ta nouvelle priorité a bien été prise en compte. Les mêmes modèles restent en tête, dans le même ordre.";
}

type Profile = TechnicalEntry["model"] & Pick<CandidateModel, "os" | "id" | "name">;

// Appliquer les mêmes mesures aux fiches sans offre, sans prix ni configuration fictifs (même calcul que rank()).
export function rankProfiles<T extends Profile>(pool: T[], a: Answers, today: Date) {
  const entries = pool.map(model => ({ model, config: { ram_gb: null }, total: null }));
  return scoreEntries(a, entries, today)
    .map((x) => ({ ...x.e.model, score: x.score, norms: x.norms, coverage: x.coverage }))
    .sort((x, y) => y.score - x.score);
}

export function securityNote(model: Profile, a: Answers, today: Date) {
  if (!a.keepYears) return null;
  return keepYearsVerdict(a.keepYears, securityDeadline(model.support, today));
}

// Ne jamais comparer des scores normalisés sur deux ensembles différents.
export function budgetOptions(a: Answers, models: CandidateModel[], today: Date, podium = topChoices(a, models, today)) {
  const ceilings = [50, 100].map(delta => a.budget + delta).filter(n => n <= BUDGET_MAX);
  if (!ceilings.length) return null;
  const entries = admissibleEntries({ ...a, budget: ceilings[ceilings.length - 1] }, models, today);
  const base = podium[0];
  if (!entries.length) return null;
  const seen = new Set<string>();
  const options = ceilings.flatMap(budget => {
    // Même moteur que le bouton « Explorer ». Ne jamais remplacer le premier choix
    // par un autre modèle pour la seule raison que ses frais restent à vérifier.
    const winner = topChoices({ ...a, budget }, models, today, 1)[0];
    if (!winner || winner.total === null || winner.total <= a.budget || winner.model.id === base?.model.id || seen.has(winner.model.id)) return [];
    const next = { ...winner, total: winner.total };
    seen.add(next.model.id);
    const gains: Priority[] = [], losses: Priority[] = [], unknown: Priority[] = [];
    if (base) for (const p of a.priorities) {
      if (p === "longevite" && [base, next].some(c => securityDeadline(c.model.support, today).atLeast)) {
        unknown.push(p);
        continue;
      }
      if (p === "fluidite" && ![base, next].every(c => typeof c.model.specs.chip_score === "number"
        && typeof c.model.specs.refresh_hz === "number" && typeof (c.config.ram_gb ?? c.model.specs.ram_gb) === "number")) {
        unknown.push(p);
        continue;
      }
      const prev = rawMetric(p, base, a, today);
      const after = rawMetric(p, next, a, today);
      if (p === "fluidite" && prev !== null && after !== null &&
          (after - prev) * (Number(next.model.specs.chip_score) - Number(base.model.specs.chip_score)) < 0) {
        // Une fréquence d’écran supérieure ne suffit pas à conclure quand la puce est moins puissante.
        unknown.push(p);
        continue;
      }
      if (prev === null || after === null) unknown.push(p);
      else if (after > prev) gains.push(p);
      else if (after < prev) losses.push(p);
    }
    const security = securityNote(next.model, a, today);
    const covers = security?.ok && base && securityNote(base.model, a, today)?.ok === false;
    if (base && !gains.length && !covers) return [];
    return [{ budget, next, gains, losses, unknown, security }];
  });
  return { base, options, max: ceilings[ceilings.length - 1], hasMore: entries.some(e => e.total > a.budget) };
}
