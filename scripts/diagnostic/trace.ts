/**
 * Trace du classement — outil LOCAL de diagnostic, jamais importé par le site (aucune page, aucune route).
 *
 * Réutilise le vrai calcul (src/lib/engine.ts, src/lib/explain.ts, src/lib/advice.ts, src/lib/pistes.ts) sans
 * le modifier ni inventer de poids : les contributions sont recalculées avec les mêmes fonctions exportées
 * (effectiveWeights, quality, scoredValue, profileFit, poids de src/lib/weights.ts), puis comparées au score
 * renvoyé par rank(). Tout écart est signalé (`ecartScore`) : la trace ne peut pas dériver silencieusement.
 */
import {
  admissibleEntries, effectiveWeights, isFresh, rangeEvidence, rangeMode, rangeSavings, meetsModelRequirements, offerFunnel, offerTotal, profileFit, quality, rank,
  rawMetric, scoredValue, shownPrice, topChoices, verifyEntries, AUTONOMY_H_PER_MAH, formatMatches,
  type Answers, type CandidateModel, type Choice, type Coverage, type Entry, type Priority, type Funnel,
} from "../../src/lib/engine";
import { UNKNOWN_PROFILE } from "../../src/lib/weights";
import { explainChoices, MEANINGFUL_GAP } from "../../src/lib/explain";
import { rankProfiles } from "../../src/lib/advice";
import { catalogLeads, type LeadInput } from "../../src/lib/pistes";
import { securityDeadline } from "../../src/lib/support";

export type Model = CandidateModel & Partial<LeadInput>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r3 = (x: number) => Math.round(x * 1000) / 1000;

// ───────── Exclusions (même ordre que offerFunnel, vérifié par les tests) ─────────

export type Exclusion = keyof Funnel;
export function offerStatus(m: CandidateModel, c: CandidateModel["configs"][number], o: CandidateModel["configs"][number]["offers"][number], a: Answers, today: Date): Exclusion {
  if (o.is_demo) return "demo";
  if (!o.available || o.stock === "rupture") return "indisponible";
  if (o.variant_check === "ecart") return "variante";
  if (!isFresh(o, today)) return "perime";
  if (a.os !== "any" && m.os !== a.os) return "systeme";
  if (!a.conditions.includes(o.condition)) return "etat";
  if (a.minStorage && c.storage_gb < a.minStorage) return "stockage";
  if (a.esim && m.specs.esim !== true) return "esim";
  if (a.need5g && m.net5g !== "oui") return "net5g";
  if (!meetsModelRequirements(m, { ...a, os: "any", esim: false, need5g: false, includeBrands: [], excludeBrands: [] })) return "exigences";
  if ((a.includeBrands?.length && !a.includeBrands.includes(m.brand_id)) || a.excludeBrands?.includes(m.brand_id)) return "marques";
  const t = offerTotal(o);
  if (t !== null) return t <= a.budget + 0.005 ? "confirmee" : "hors_budget";
  return shownPrice(o) <= a.budget + 0.005 ? "a_verifier" : "hors_budget";
}

/** Exigence non satisfaite d'un modèle, en clair (première rencontrée). */
export function requirementGap(m: CandidateModel, a: Answers): string | null {
  if (a.os !== "any" && m.os !== a.os) return "système";
  if (a.esim && m.specs.esim !== true) return m.specs.esim === undefined ? "eSIM inconnue" : "sans eSIM";
  if (a.need5g && m.net5g !== "oui") return m.net5g === null ? "5G non prouvée" : "4G seulement";
  if (a.needWireless && m.specs.wireless !== true) return m.specs.wireless === undefined ? "recharge sans fil inconnue" : "sans recharge sans fil";
  if (a.needDualSim && m.specs.dual_sim !== true) return "double SIM non confirmée";
  if (a.needWater && !meetsModelRequirements(m, { ...a, os: "any", esim: false, need5g: false, needWireless: false, needDualSim: false, sizeStrict: false, includeBrands: [], excludeBrands: [] }))
    return typeof m.specs.ip === "string" ? `étanchéité insuffisante (${m.specs.ip})` : "indice IP inconnu";
  if (a.sizeStrict && a.size && !formatMatches(m, a.size)) return `hors format ${a.size} (${m.specs.screen_in ?? "?"}″)`;
  if (!meetsModelRequirements(m, a)) return "marques";
  return null;
}

// ───────── Provenance des données utilisées par chaque critère ─────────

export type Provenance = "mesure" | "annonce" | "estimation" | "avis" | "inconnu";
export function provenance(p: Priority, m: CandidateModel, today: Date): { source: Provenance; detail: string } {
  const s = m.specs;
  switch (p) {
    case "autonomie": {
      const h = num(m.measured.autonomy_h);
      const press = m.reviews?.autonomie?.verdict;
      const tail = press ? `, avis des tests : ${press}` : "";
      if (h !== null) return { source: "mesure", detail: `${h} h (étiquette UE)${tail}` };
      const mah = num(s.battery_mah);
      return mah !== null ? { source: "estimation", detail: `${mah} mAh × ${AUTONOMY_H_PER_MAH} × 0,9 = ${r3(mah * AUTONOMY_H_PER_MAH * 0.9)} h estimées${tail}` } : { source: "inconnu", detail: "ni mesure ni capacité" };
    }
    case "fluidite": case "jeux": {
      const key = p === "jeux" ? (num(s.chip_gaming) !== null ? "chip_gaming" : "chip_score") : "chip_score";
      const sc = num(s[key]);
      if (sc !== null) return { source: "mesure", detail: `${key} ${sc}/100 (indice PickJust), ${s.refresh_hz ?? "?"} Hz, RAM ${s.ram_gb ?? "?"} Go` };
      const tier = num(s.chip_tier);
      return tier !== null ? { source: "estimation", detail: `niveau de puce ${tier}/5 × 20, ${s.refresh_hz ?? "?"} Hz` } : { source: "inconnu", detail: "puce non renseignée" };
    }
    case "photo": case "video": {
      const v = m.reviews?.[p]?.verdict;
      const eq = p === "photo" ? `zoom ${s.optical_zoom ?? "?"}, OIS ${s.ois ?? "?"}, UGA ${/ultra[ ‑-]*grand[ ‑-]*angle/i.test(String(s.cameras ?? "")) ? "oui" : "?/non"}, puce ${s.chip_tier ?? "?"}/5`
        : `vidéo « ${String(s.video ?? "?").slice(0, 60)} », OIS ${s.ois ?? "?"}, puce ${s.chip_tier ?? "?"}/5`;
      return { source: v ? "avis" : s.ois === undefined && s.cameras === undefined && s.video === undefined ? "inconnu" : "annonce", detail: `${eq}${v ? `, avis : ${v}` : ", aucun test retenu"}` };
    }
    case "longevite": {
      const d = securityDeadline(m.support, today);
      return d.monthsLeft !== null ? { source: "annonce", detail: `${d.monthsLeft} mois de correctifs (${m.support?.security_end ?? "?"})` }
        : { source: d.announcedYears ? "estimation" : "inconnu", detail: d.announcedYears ? `${d.announcedYears} ans annoncés sans date de départ : non noté` : "aucune échéance" };
    }
    case "ecran": return { source: s.screen_tech || s.refresh_hz ? "annonce" : "inconnu", detail: `${s.screen_tech ?? "?"} ${s.refresh_hz ?? "?"} Hz` };
    case "resistance": return { source: s.ip ? "annonce" : "inconnu", detail: `${s.ip ?? "IP ?"}, chute ${s.eu_drop_class ?? "?"}` };
    case "une_main": return { source: s.width_mm && s.weight_g ? "annonce" : "inconnu", detail: `${s.width_mm ?? "?"} mm, ${s.weight_g ?? "?"} g` };
    case "prix": return { source: "annonce", detail: "coût total de l'offre" };
  }
}

// ───────── Contributions au score ─────────

export interface QualityRow {
  q: Priority;
  /** Poids effectif (effectiveWeights) et d'où il vient (priorité n°k, usage, intensité, pour qui, économie). */
  weight: number; sources: string[];
  /** Valeur brute (unité du critère), valeur sur l'échelle fixe (null = inconnue), valeur retenue, points. */
  raw: number | null; value: number | null; retained: number; points: number;
  coverage: Coverage; source: Provenance; detail: string;
}
export interface Contribution {
  modelId: string; name: string; total: number; shown: number; storage: number; condition: string; seller: string; reconstituee: boolean;
  checkedAt: string; confirmed: boolean;
  qualities: QualityRow[];
  /** Parts du profil qui ne sont pas des qualités (taille, durée, lisibilité) : poids, valeur, points. */
  profile: { k: string; weight: number; value: number; points: number }[];
  /** Précisions ignorées parce que la qualité est déjà demandée en priorité (aucune double contribution). */
  covered: string[];
  score: number;
  /** Différence entre la somme recalculée et le score de rank() : doit valoir 0. */
  ecartScore: number;
}

export function contributions(a: Answers, entries: Entry[], today: Date): { rows: Contribution[]; ranked: ReturnType<typeof rank> } {
  const w = effectiveWeights(a);
  const ranked = rank(a, entries, today);
  const rows = ranked.map((x) => {
    const qualities: QualityRow[] = (Object.entries(w.quality) as [Priority, number][]).map(([q, weight]) => {
      const qq = quality(q, x.e, a, today);
      const retained = scoredValue(q, qq);
      const raw = rawMetric(q, x.e, a, today);
      const sources = w.sources[q]!.map((s) => (s === "priorite" ? `priorité n°${a.priorities.indexOf(q) + 1}` : s));
      return { q, weight: r3(weight), sources, raw: raw === null ? null : r3(raw), value: qq.value === null ? null : r3(qq.value), retained: r3(retained), points: weight * retained, coverage: qq.coverage, ...provenance(q, x.e.model, today) };
    });
    const fit = profileFit(x.e, a, today).parts;
    const profile = (Object.entries(w.profile) as [keyof typeof fit, number][]).map(([k, weight]) => ({ k, weight: r3(weight), value: r3(fit[k] ?? UNKNOWN_PROFILE), points: weight * (fit[k] ?? UNKNOWN_PROFILE) }));
    const sum = qualities.reduce((t, c) => t + c.points, 0) + profile.reduce((t, c) => t + c.points, 0);
    return {
      modelId: x.e.model.id, name: x.e.model.name, total: x.e.total, shown: shownPrice(x.e.offer), storage: x.e.config.storage_gb,
      condition: x.e.offer.condition, seller: x.e.offer.seller, reconstituee: !!(x.e.offer as { reconstituee?: boolean }).reconstituee,
      checkedAt: x.e.offer.checked_at, confirmed: offerTotal(x.e.offer) !== null,
      qualities: qualities.map((c) => ({ ...c, points: r3(c.points) })), profile: profile.map((c) => ({ ...c, points: r3(c.points) })),
      covered: w.covered.map((c) => `${c.from} → ${c.quality}`),
      score: r3(x.score), ecartScore: r3(sum - x.score),
    };
  });
  return { rows, ranked };
}

/** Pool réellement classé par topChoices (offres confirmées + offres à vérifier des modèles sans offre confirmée). */
export function podiumPool(a: Answers, models: CandidateModel[], today: Date): Entry[] {
  const confirmed = admissibleEntries(a, models, today);
  const ids = new Set(confirmed.map((e) => e.model.id));
  return [...confirmed, ...verifyEntries(a, models, today).filter((e) => !ids.has(e.model.id))];
}

/** Top 3 en retirant un facteur (comparaison contrefactuelle, même moteur). */
export function counterfactuals(a: Answers, models: CandidateModel[], today: Date): { label: string; top: string[] }[] {
  const ids = (x: Answers) => topChoices(x, models, today).map((c) => c.model.name);
  const out: { label: string; top: string[] }[] = [];
  a.priorities.forEach((p, k) => {
    if (a.priorities.length > 1) out.push({ label: `sans la priorité n°${k + 1} (${p})`, top: ids({ ...a, priorities: a.priorities.filter((x) => x !== p) }) });
  });
  if (a.usages?.length) out.push({ label: "sans les usages cochés", top: ids({ ...a, usages: [] }) });
  if (a.usage) out.push({ label: `sans l'intensité (${a.usage})`, top: ids({ ...a, usage: null }) });
  if (a.size && !a.sizeStrict) out.push({ label: `sans la préférence de format (${a.size})`, top: ids({ ...a, size: null }) });
  if (a.usage || a.usages?.length || a.size) out.push({ label: "priorités seules (sans usages, intensité ni format)", top: ids({ ...a, usages: [], usage: null, size: a.sizeStrict ? a.size : null }) });
  return out;
}

/** Points « En retrait / Données insuffisantes / Format » affichés sous chaque carte (logique recopiée de Advice.tsx › Tradeoffs). */
export function tradeoffPoints(a: Answers, c: Pick<Choice, "model" | "norms">, best: Partial<Record<Priority, number>> = {}): string[] {
  const prios = a.priorities.filter((p) => p !== "prix" && !(p === "longevite" && a.keepYears));
  const unknown = prios.filter((p) => p !== "jeux" && c.norms?.[p] == null);
  const weak = prios.filter((p) => c.norms?.[p] != null && best[p] !== undefined && best[p]! - c.norms[p]! >= MEANINGFUL_GAP);
  const out: string[] = [];
  if (weak.length) out.push(`En retrait sur ${weak.join(", ")}`);
  if (unknown.length) out.push(`Données insuffisantes : ${unknown.join(", ")}`);
  if (a.size && !a.sizeStrict && !formatMatches(c.model, a.size)) out.push("Format différent de ta préférence");
  return out;
}

export interface Trace {
  answers: Answers;
  funnel: Funnel;
  exclusions: { model: string; offers: { storage: number; condition: string; seller: string; price: number; total: number | null; checkedAt: string; status: Exclusion; reconstituee: boolean }[]; gap: string | null }[];
  contributions: Contribution[];
  podium: { rank: number; name: string; total: number | null; shown: number; why: string; lead: string; versus: string | null; behind: string | null; tradeoff: string | null; press: string | null; others: string | null; points: string[]; diversity?: string }[];
  shared: string | null;
  /** Intention de gamme appliquée, gamme prouvée de chaque carte, économies présentées à part. */
  range: { mode: string; podium: string[] };
  savings: string[];
  leads: { name: string; score: number; norms: Record<string, number | null | undefined> }[];
  counterfactuals: { label: string; top: string[] }[];
}

export function trace(a: Answers, models: Model[], today: Date, opts: { counterfactual?: boolean } = {}): Trace {
  const funnel = offerFunnel(a, models, today);
  const exclusions = models.filter((m) => m.configs.some((c) => c.offers.length)).map((m) => ({
    model: m.name, gap: requirementGap(m, a),
    offers: m.configs.flatMap((c) => c.offers.map((o) => ({
      storage: c.storage_gb, condition: o.condition, seller: o.seller, price: o.price, total: offerTotal(o), checkedAt: o.checked_at,
      status: offerStatus(m, c, o, a, today), reconstituee: !!(o as { reconstituee?: boolean }).reconstituee,
    }))),
  }));
  const pool = podiumPool(a, models, today);
  const { rows } = contributions(a, pool, today);
  const choices = topChoices(a, models, today);
  const ex = choices.length ? explainChoices(choices, a, today) : { shared: null, items: [] };
  const best: Partial<Record<Priority, number>> = {};
  for (const c of choices) for (const [p, v] of Object.entries(c.norms ?? {}) as [Priority, number | null][]) if (v != null) best[p] = Math.max(best[p] ?? -Infinity, v);
  const savings = rangeSavings(a, models, today, choices).map((c) => `${c.model.name} · ${c.total ?? c.shown} €`);
  const range = { mode: rangeMode(a), podium: choices.map((c) => `${c.model.name} : ${rangeEvidence(c.model, today).level}`) };
  const podium = choices.map((c, i) => ({
    rank: i + 1, name: c.model.name, total: c.total, shown: c.shown, why: c.why, lead: ex.items[i].lead, versus: ex.items[i].versus,
    behind: ex.items[i].behind, tradeoff: ex.items[i].tradeoff, press: ex.items[i].press, others: ex.items[i].others ?? null, points: tradeoffPoints(a, c, best), diversity: c.diversity,
  }));
  // Pistes sans prix (affichées quand aucune offre ne correspond) : même logique que la page de résultats.
  let leads: Trace["leads"] = [];
  if (!choices.length && models.every((m) => "minNew" in m)) {
    const catalog = models.filter((m) => meetsModelRequirements(m, a)) as (Model & LeadInput)[];
    leads = rankProfiles(catalogLeads(catalog, a, Infinity, today), a, today).slice(0, 3)
      .map((m) => ({ name: m.name, score: r3(m.score), norms: m.norms as Record<string, number | null | undefined> }));
  }
  return {
    answers: a, funnel, exclusions, contributions: rows, podium, shared: ex.shared, leads, range, savings,
    counterfactuals: opts.counterfactual === false ? [] : counterfactuals(a, models, today),
  };
}

// ───────── Rendu Markdown ─────────

const eur = (n: number | null) => (n === null ? "—" : `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} €`);
export function renderTrace(title: string, t: Trace, today: Date, limit = 8): string {
  const a = t.answers;
  const L: string[] = [`### ${title}`, "", "```", new URLSearchParams(Object.entries({ budget: a.budget, etat: a.conditions.join(","), prio: a.priorities.join(","), os: a.os, usage: a.usage ?? "", usages: (a.usages ?? []).join(","), taille: a.size ?? "", format: a.sizeStrict ? "1" : "", sansfil: a.needWireless ? "1" : "", etanche: a.needWater ? "1" : "", "5g": a.need5g ? "1" : "", doublesim: a.needDualSim ? "1" : "" }).filter(([, v]) => v !== "").map(([k, v]) => [k, String(v)])).toString(), "```", ""];
  const f = t.funnel;
  L.push(`**Entonnoir** : ${f.total} offres · confirmées ${f.confirmee} · à vérifier ${f.a_verifier} · hors budget ${f.hors_budget} · système ${f.systeme} · état ${f.etat} · exigences ${f.exigences} · 5G ${f.net5g} · périmées ${f.perime} · indisponibles ${f.indisponible}.`, "");
  const kept = t.exclusions.filter((x) => x.offers.some((o) => o.status === "confirmee" || o.status === "a_verifier"));
  const near = t.exclusions.filter((x) => !kept.includes(x) && x.offers.some((o) => o.status === "exigences" || o.status === "net5g" || o.status === "hors_budget"));
  if (near.length) L.push(`**Écartés (exigence ou budget)** : ${near.slice(0, 12).map((x) => `${x.model} (${x.gap ?? `dès ${eur(Math.min(...x.offers.map((o) => o.total ?? o.price)))}`})`).join(" · ")}${near.length > 12 ? ` … +${near.length - 12}` : ""}.`, "");
  if (t.contributions.length) {
    const qs = t.contributions[0].qualities.map((x) => x.q);
    const pk = t.contributions[0].profile.map((x) => x.k);
    L.push(`| # | Modèle · offre retenue | ${qs.map((q) => `${q} (${t.contributions[0].qualities.find((x) => x.q === q)!.sources.join(" + ")} · poids ${t.contributions[0].qualities.find((x) => x.q === q)!.weight})`).join(" | ")}${pk.map((k) => ` | ${k}`).join("")} | Score |`);
    L.push(`|---|---|${qs.map(() => "---").join("|")}${pk.map(() => "|---").join("")}|---|`);
    t.contributions.slice(0, limit).forEach((c, i) => {
      L.push(`| ${i + 1} | ${c.name} · ${c.storage || "?"} Go · ${eur(c.total)}${c.confirmed ? "" : " (frais à vérifier)"}${c.reconstituee ? " · reconstituée" : ""} | ${c.qualities.map((x) => `${x.raw ?? "?"} → ${x.value ?? `inconnu (${x.retained})`} = **${x.points}** _(${x.coverage})_`).join(" | ")}${c.profile.map((x) => ` | ${x.value} = **${x.points}**`).join("")} | **${c.score}**${Math.abs(c.ecartScore) > 0.001 ? ` ⚠ écart ${c.ecartScore}` : ""} |`);
    });
    L.push("");
    if (t.contributions[0].covered.length) L.push(`**Précisions sans double contribution** (qualité déjà demandée en priorité) : ${t.contributions[0].covered.join(" · ")}.`, "");
    const used = t.contributions.slice(0, 3);
    L.push("**Provenance des données (podium du classement)** :");
    for (const c of used) L.push(`- ${c.name} : ${c.qualities.map((x) => `${x.q} = ${x.detail}`).join(" ; ")}`);
    L.push("");
  }
  L.push(`**Gamme** : mode ${t.range.mode}${t.range.podium.length ? ` · ${t.range.podium.join(" · ")}` : ""}${t.savings.length ? ` · économies présentées à part : ${t.savings.join(" ; ")}` : ""}.`, "");
  if (t.podium.length) {
    L.push(`**Podium affiché**${t.shared ? ` — point commun : « ${t.shared} »` : ""}`);
    for (const p of t.podium) {
      L.push(`${p.rank}. **${p.name}** — ${eur(p.total ?? p.shown)}${p.total === null ? " (frais à vérifier)" : ""}${p.diversity ? ` · ajouté pour la diversité ${p.diversity}` : ""}`);
      L.push(`   - Accroche : « ${p.lead} »`);
      if (p.versus) L.push(`   - ${p.rank === 1 ? "Pourquoi il est N°1" : "Pourquoi le choisir"} : « ${p.versus} »`);
      if (p.behind) L.push(`   - Pourquoi il est N°${p.rank} : « ${p.behind} »`);
      if (p.tradeoff) L.push(`   - Compromis : « ${p.tradeoff} »`);
      if (p.points.length) L.push(`   - Sous la carte : ${p.points.join(" · ")}`);
      if (p.press) L.push(`   - Presse : « ${p.press} »`);
      if (p.others) L.push(`   - Autres différences (hors classement) : « ${p.others} »`);
    }
    L.push("");
  } else if (t.leads.length) {
    L.push("**Aucune offre : pistes sans prix, affichées sans rang (« Piste à vérifier »)**");
    t.leads.forEach((l, i) => L.push(`${i + 1}. ${l.name} — score ${l.score} · ${Object.entries(l.norms).map(([k, v]) => `${k} ${v === null || v === undefined ? "inconnu" : r3(v)}`).join(", ")}`));
    L.push("");
  } else L.push("**Aucun podium.**", "");
  if (t.counterfactuals.length) {
    L.push("**Comparaisons en retirant un facteur (même moteur)** :");
    for (const c of t.counterfactuals) L.push(`- ${c.label} → ${c.top.join(" · ") || "aucun"}`);
    L.push("");
  }
  void today;
  return L.join("\n");
}
