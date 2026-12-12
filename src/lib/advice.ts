import { admissibleEntries, normalizeAll, photoMask, profileFit, rank, rawMetric, USAGE_METRICS, type Answers, type CandidateModel, type Priority, type TechnicalEntry } from "./engine";
import { OS_PREFERENCE_BONUS, PRIORITY_RANK_WEIGHTS, PROFILE_WEIGHT, USAGES_WEIGHT } from "./weights";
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

// Appliquer les mêmes mesures aux fiches sans offre, sans prix ni configuration fictifs.
export function rankProfiles<T extends Profile>(pool: T[], a: Answers, today: Date) {
  const entries = pool.map(model => ({ model, config: { ram_gb: null }, total: null }));
  const uses = [...new Set((a.usages ?? []).flatMap(u => USAGE_METRICS[u]))];
  const metrics = [...new Set([...a.priorities, ...uses])];
  const mask = photoMask(pool.map(m => m.specs));
  const scores = new Map(metrics.map(p => [p, normalizeAll(entries.map(e => rawMetric(p, e, a, today, mask)))]));
  const weights = PRIORITY_RANK_WEIGHTS[a.priorities.length as 1 | 2 | 3];
  return entries.map((e, i) => {
    const value = (p: Priority) => scores.get(p)?.[i] ?? 0;
    let score = a.priorities.reduce((sum, p, k) => sum + weights[k] * value(p), 0);
    if (uses.length) score += USAGES_WEIGHT * uses.reduce((sum, p) => sum + value(p), 0) / uses.length;
    score += PROFILE_WEIGHT * profileFit(e, a, today).fit;
    if (a.osPref === e.model.os) score += OS_PREFERENCE_BONUS;
    return { ...e.model, score, norms: Object.fromEntries(metrics.map(p => [p, scores.get(p)?.[i]])) };
  }).sort((x, y) => y.score - x.score);
}

export function securityNote(model: Profile, a: Answers, today: Date) {
  if (!a.keepYears) return null;
  return keepYearsVerdict(a.keepYears, securityDeadline(model.support, today));
}

// Ne jamais comparer des scores normalisés sur deux ensembles différents.
export function budgetOptions(a: Answers, models: CandidateModel[], today: Date) {
  const ceilings = [50, 100].map(delta => a.budget + delta).filter(n => n <= BUDGET_MAX);
  if (!ceilings.length) return null;
  const entries = admissibleEntries({ ...a, budget: ceilings[ceilings.length - 1] }, models, today);
  const best = (budget: number) => rank({ ...a, budget }, entries.filter(e => e.total <= budget), today)[0]?.e;
  const base = best(a.budget);
  if (!entries.length) return null;
  const mask = photoMask(entries.map(e => e.model.specs));
  const seen = new Set<string>();
  const options = ceilings.flatMap(budget => {
    const next = best(budget);
    if (!next || next.total <= a.budget || next.model.id === base?.model.id || seen.has(next.model.id)) return [];
    seen.add(next.model.id);
    const gains: Priority[] = [], losses: Priority[] = [], unknown: Priority[] = [];
    if (base) for (const p of a.priorities) {
      const prev = rawMetric(p, base, a, today, mask);
      const after = rawMetric(p, next, a, today, mask);
      if (prev === null || after === null) unknown.push(p);
      else if (after > prev) gains.push(p);
      else if (after < prev) losses.push(p);
    }
    const security = securityNote(next.model, a, today);
    const covers = security?.ok && base && !securityNote(base.model, a, today)?.ok;
    if (base && !gains.length && !covers) return [];
    return [{ budget, next, gains, losses, unknown, security }];
  });
  return { base, options, max: ceilings[ceilings.length - 1], hasMore: entries.some(e => e.total > a.budget) };
}
