// Étape 3 · §0.4 : analyse de sensibilité, SANS modifier les poids du site. Les variantes sont simulées sur les
// contributions renvoyées par le moteur (scoreEntries) : score' = score − contribution d'origine + contribution simulée.
// Usage : npx tsx scripts/diagnostic/sensibilite.ts [--sortie=fichier.md]
import fs from "node:fs";
import path from "node:path";
import {
  effectiveWeights, quality, rangeEvidence, rangeFilter, rangeMode, scoreEntries, topChoices,
  type Answers, type Entry, type Priority, type Scored,
} from "../../src/lib/engine";
import { segmentOf } from "../../src/lib/chips";
import { PROFILE_WEIGHT, UNKNOWN_VALUE, USAGES_WEIGHT } from "../../src/lib/weights";
import { CAS, FIGE, catalogueFige } from "../../tests/fixtures/classement/profils";
import { AUDIT, auditAnswers } from "./audit27";
import { podiumPool, type Model } from "./trace";

const today = FIGE;
const real = catalogueFige();
type Row = Scored<Entry>;

/** Profils : 27 de l'audit (catalogue réel figé) + cas techniques de l'étape 2 (leur propre jeu de modèles). */
const cases: { id: string; a: Answers; models: Model[] }[] = [
  ...AUDIT.map((p) => ({ id: p.id, a: auditAnswers(p.q), models: real })),
  ...CAS.map((p) => ({ id: p.id, a: p.answers, models: p.pool === "fige" ? real : p.pool })),
];

/** Pool du podium (mêmes offres et même filtre de gamme que topChoices), une ligne par modèle (meilleur score). */
function scored(a: Answers, models: Model[]): Row[] {
  const rows = scoreEntries(a, rangeFilter(a, podiumPool(a, models, today), today), today)
    .sort((x, y) => y.score - x.score || x.e.total - y.e.total);
  const seen = new Set<string>();
  return rows.filter((x) => (seen.has(x.e.model.id) ? false : (seen.add(x.e.model.id), true)));
}
/** Podium normal (mode meilleur / haut) après une modification des scores. Les modes prix / économie sont exclus. */
function podiumWith(rows: Row[], adjust: (r: Row) => number): string[] {
  return rows.map((r) => ({ r, s: adjust(r) })).sort((x, y) => y.s - x.s || x.r.e.total - y.r.e.total).slice(0, 3).map((x) => x.r.e.model.name);
}
const sortedByScore = (a: Answers) => a.priorities[0] !== "prix" && rangeMode(a) !== "eco";
const fmt = (l: string[]) => l.join(" › ") || "—";
const out: string[] = ["# Étape 3 · Analyse de sensibilité (simulation, poids du site inchangés)", "",
  `Catalogue réel figé au ${today.toISOString().slice(0, 10)} pour P01–P28 ; jeux fictifs pour les cas techniques. Les profils triés par prix (priorité prix en n°1) ou en mode économie ne sont pas concernés par les variantes de poids (ordre par prix).`, ""];

// ───────── 1. Poids de la taille ─────────
out.push("## 1. Poids de la préférence de taille seule (0,35 actuel → 0,15 → 0,10)", "",
  `Seule la part « taille » est rééchelonnée (contribution × w / ${PROFILE_WEIGHT}) ; les autres parts du profil restent identiques.`, "",
  "| Profil | 0,35 (actuel) | 0,15 | 0,10 | Vainqueur sensible |", "|---|---|---|---|---|");
const sizeSensitive: string[] = [];
for (const c of cases.filter((c) => c.a.size && sortedByScore(c.a))) {
  const rows = scored(c.a, c.models);
  const share = effectiveWeights(c.a).profile.taille ?? 0;
  const p = (w: number) => podiumWith(rows, (r) => r.score - (r.contrib.taille ?? 0) + (r.contrib.taille ?? 0) * (share ? (w * share / PROFILE_WEIGHT) / share : 0));
  const [a, b, d] = [p(PROFILE_WEIGHT), p(0.15), p(0.1)];
  const sens = a[0] !== b[0] || a[0] !== d[0];
  if (sens) sizeSensitive.push(`${c.id} : ${a[0]} → ${b[0]} (0,15) / ${d[0]} (0,10)`);
  out.push(`| ${c.id} | ${fmt(a)} | ${fmt(b)} | ${fmt(d)} | ${sens ? "**oui**" : "non"} |`);
}

// ───────── 2. Besoins secondaires ─────────
out.push("", `## 2. Préférences supplémentaires (usages, intensité, « pour qui » : ${USAGES_WEIGHT} actuel → moitié → zéro)`, "",
  "| Profil | actuel | moitié | sans | Vainqueur sensible |", "|---|---|---|---|---|");
const secSensitive: string[] = [];
for (const c of cases.filter((c) => sortedByScore(c.a))) {
  const w = effectiveWeights(c.a);
  const secondary = (Object.keys(w.quality) as Priority[]).filter((q) => !w.sources[q]!.includes("priorite"));
  if (!secondary.length) continue;
  const rows = scored(c.a, c.models);
  const p = (k: number) => podiumWith(rows, (r) => r.score - secondary.reduce((s, q) => s + (r.contrib[q] ?? 0) * (1 - k), 0));
  const [a, b, d] = [p(1), p(0.5), p(0)];
  const sens = a[0] !== b[0] || a[0] !== d[0];
  if (sens) secSensitive.push(`${c.id} : ${a[0]} → ${b[0]} (moitié) / ${d[0]} (sans)`);
  out.push(`| ${c.id} | ${fmt(a)} | ${fmt(b)} | ${fmt(d)} | ${sens ? "**oui**" : "non"} |`);
}

// ───────── 3. P28 : décomposition de l'écart ─────────
out.push("", "## 3. P28 : décomposition de l'écart Galaxy S26 − Galaxy S26 FE", "");
for (const [label, q] of [["avec compact", AUDIT.find((x) => x.id === "P28")!.q], ["sans préférence de taille", AUDIT.find((x) => x.id === "P28")!.q.replace("&taille=compact", "")]] as const) {
  const a = auditAnswers(q);
  const rows = scored(a, real);
  const s = rows.find((r) => r.e.model.name === "Galaxy S26")!, fe = rows.find((r) => r.e.model.name === "Galaxy S26 FE")!;
  const keys = [...new Set([...Object.keys(s.contrib), ...Object.keys(fe.contrib)])];
  out.push(`### ${label}`, "", "| Part | S26 | S26 FE | Écart S26 − FE |", "|---|---|---|---|");
  for (const k of keys) {
    const x = s.contrib[k as keyof Row["contrib"]] ?? 0, y = fe.contrib[k as keyof Row["contrib"]] ?? 0;
    out.push(`| ${k} | ${x.toFixed(3)} | ${y.toFixed(3)} | ${(x - y >= 0 ? "+" : "") + (x - y).toFixed(3)} |`);
  }
  out.push(`| **total** | **${s.score.toFixed(3)}** | **${fe.score.toFixed(3)}** | **${(s.score - fe.score >= 0 ? "+" : "") + (s.score - fe.score).toFixed(3)}** |`, "");
}

// ───────── 4. Données masquées ─────────
// Valeurs de remplacement : p10 (règle actuelle), p25, médiane, 0. Calculées sur le catalogue réel.
const base: Answers = { budget: 5000, conditions: ["neuf"], priorities: ["photo"], os: "any" };
const pct: Record<string, Record<Priority, number>> = { p25: {} as Record<Priority, number>, mediane: {} as Record<Priority, number> };
for (const p of Object.keys(UNKNOWN_VALUE) as Priority[]) {
  if (p === "prix") continue;
  const vals = real.map((m) => quality(p, { model: m, config: { ram_gb: m.configs[0]?.ram_gb ?? null }, total: null } as unknown as Entry, base, today).value)
    .filter((v): v is number => v !== null).sort((x, y) => x - y);
  pct.p25[p] = vals[Math.floor(0.25 * (vals.length - 1))];
  pct.mediane[p] = vals[Math.floor(0.5 * (vals.length - 1))];
}
const hyps: Record<string, (p: Priority) => number> = { "p10 (actuel)": (p) => UNKNOWN_VALUE[p], p25: (p) => pct.p25[p], médiane: (p) => pct.mediane[p], zéro: () => 0 };
out.push("## 4. Données masquées artificiellement", "",
  "Pour chaque profil trié par score, chaque qualité **connue** du N°1 est masquée tour à tour (traitée comme inconnue) et remplacée par chaque hypothèse. On compte les cas où le N°1 perd sa place. Puis la même chose pour le N°2 (peut-il passer devant si sa donnée était inconnue ?).", "",
  "| Hypothèse | Masquages testés (N°1) | N°1 détrôné | Masquages testés (N°2) | N°2 passe devant |", "|---|---|---|---|---|");
const flips: Record<string, string[]> = {};
for (const [h, val] of Object.entries(hyps)) {
  let t1 = 0, f1 = 0, t2 = 0, f2 = 0; flips[h] = [];
  for (const c of cases.filter((c) => sortedByScore(c.a))) {
    const rows = scored(c.a, c.models);
    if (rows.length < 2) continue;
    const w = effectiveWeights(c.a).quality;
    for (const [who, idx] of [["N°1", 0], ["N°2", 1]] as const) {
      const target = rows[idx];
      for (const q of Object.keys(w) as Priority[]) {
        if (q === "prix" || target.norms[q] == null) continue;
        const sim = (r: Row) => (r === target ? r.score - (r.contrib[q] ?? 0) + w[q]! * val(q) : r.score);
        const top = podiumWith(rows, sim)[0];
        if (who === "N°1") { t1++; if (top !== target.e.model.name) { f1++; flips[h].push(`${c.id} : ${target.e.model.name} masqué sur ${q} → ${top}`); } }
        else { t2++; if (top === target.e.model.name) { f2++; flips[h].push(`${c.id} : N°2 ${target.e.model.name} masqué sur ${q} → passe N°1`); } }
      }
    }
  }
  out.push(`| ${h} | ${t1} | ${f1} | ${t2} | ${f2} |`);
}
out.push("", "Détail des basculements :", "");
for (const [h, l] of Object.entries(flips)) out.push(`- **${h}** : ${l.length ? l.join(" ; ") : "aucun"}`);
out.push("", "Lecture : avec l'hypothèse « médiane », masquer une donnée faible fait gagner un modèle (il serait récompensé pour son silence) ; avec « zéro », un modèle peu documenté est puni comme s'il était mauvais. Le p10 actuel reste prudent sans être nul.", "");

// ───────── 5. Jeux sans fréquence d'écran ni mémoire ─────────
out.push("## 5. Jeu : la fréquence d'écran et la mémoire vive ne prouvent pas la performance", "",
  "L'indice « jeux » actuel = 0,75 × puce graphique + 0,15 si écran ≥ 120 Hz (0,07 si ≥ 90 Hz) + 0,10 / 0,06 selon la mémoire. Simulation : puce graphique seule (même échelle 0..1).", "",
  "| Profil | Actuel | Puce graphique seule | Vainqueur sensible |", "|---|---|---|---|");
const gameSensitive: string[] = [];
for (const c of cases.filter((c) => (effectiveWeights(c.a).quality.jeux ?? 0) > 0 && sortedByScore(c.a))) {
  const rows = scored(c.a, c.models);
  const wj = effectiveWeights(c.a).quality.jeux!;
  const chipOnly = (r: Row) => {
    const s = r.e.model.specs as Record<string, unknown>;
    const sc = typeof s.chip_gaming === "number" ? s.chip_gaming : typeof s.chip_score === "number" ? s.chip_score : null;
    const v = sc !== null ? Math.min(1, sc / 100) : UNKNOWN_VALUE.jeux;
    return r.score - (r.contrib.jeux ?? 0) + wj * v;
  };
  const [a, b] = [podiumWith(rows, (r) => r.score), podiumWith(rows, chipOnly)];
  if (a[0] !== b[0]) gameSensitive.push(`${c.id} : ${a[0]} → ${b[0]}`);
  out.push(`| ${c.id} | ${fmt(a)} | ${fmt(b)} | ${a[0] !== b[0] ? "**oui**" : a.join() !== b.join() ? "ordre 2–3" : "non"} |`);
}

// ───────── 6. Mode économie ─────────
out.push("", "## 6. Mode « Économiser au maximum » forcé sur chaque profil", "",
  "Seuil : au moins 0,5 sur la priorité principale. On vérifie que, si aucune offre n'atteint le seuil, le classement repasse par pertinence et que la page le signale (RangeNote) ; on relève les fortes concessions (≥ 0,1) sur les priorités 2 et 3 face au meilleur du pool.", "",
  "| Profil | N°1 en économie | Seuil atteint | Message affiché | Concessions du N°1 sur P2/P3 |", "|---|---|---|---|---|");
for (const c of cases.filter((c) => c.a.priorities[0] !== "prix")) {
  const a = { ...c.a, range: "eco" as const };
  const ch = topChoices(a, c.models, today);
  if (!ch.length) continue;
  const p0 = a.priorities[0];
  const met = (ch[0].norms?.[p0] ?? 0) >= 0.5;
  const rows = scored({ ...a, range: "meilleur" }, c.models);
  const conc = a.priorities.slice(1).flatMap((p) => {
    const best = Math.max(...rows.map((r) => r.norms[p] ?? -1));
    const v = ch[0].norms?.[p];
    return v != null && best - v >= 0.1 ? [`${p} −${(best - v).toFixed(2)}`] : [];
  });
  out.push(`| ${c.id} | ${ch[0].model.name} (${ch[0].total ?? ch[0].shown} €) | ${met ? "oui" : "**non**"} | ${met ? "« La moins chère des offres qui répondent… »" : "« Aucune offre ne répond pleinement… classement par pertinence »"} | ${conc.join(", ") || "aucune"} |`);
}

// ───────── 7. Faux négatifs de gamme ─────────
out.push("", "## 7. Gamme : absence de preuve ou vraie insuffisance", "",
  "Modèles classés « haut de gamme » par l'ancienne règle (puce seule) mais pas par la règle des preuves. « incertain » = données manquantes (absence de preuve) ; « non » = repères connus et insuffisants (vraie insuffisance, souvent un ancien modèle dont le suivi restant est court).", "");
const rows7 = real.map((m) => ({ m, r: rangeEvidence(m, today), seg: segmentOf(m.specs) })).filter((x) => x.seg === "haut" && x.r.level !== "haut");
for (const lvl of ["incertain", "non"] as const) {
  const l = rows7.filter((x) => x.r.level === lvl);
  out.push(`### ${lvl} (${l.length})`, "", l.map((x) => `- ${x.m.name} : ${x.r.strengths.length} repère(s) prouvé(s) [${x.r.strengths.join(", ")}], ${x.r.known}/6 connus`).join("\n"), "");
}

// ───────── Synthèse ─────────
out.push("## Changements de vainqueur sensibles aux seuils (synthèse)", "",
  `- Poids de taille : ${sizeSensitive.join(" ; ") || "aucun"}`,
  `- Préférences supplémentaires : ${secSensitive.join(" ; ") || "aucun"}`,
  `- Indice jeux sans écran ni mémoire : ${gameSensitive.join(" ; ") || "aucun"}`,
  `- Masquage (p10 actuel) : ${flips["p10 (actuel)"].length} basculement(s) ; médiane : ${flips["médiane"].length} ; zéro : ${flips["zéro"].length}.`, "",
  "Aucune règle n'est calibrée ici pour faire gagner un modèle nommé : ces résultats restent des simulations, les poids du site ne changent pas.");

const file = process.argv.find((a) => a.startsWith("--sortie="))?.slice(9);
if (file) { fs.writeFileSync(file, out.join("\n")); console.log(`Écrit : ${path.resolve(file)}`); } else console.log(out.join("\n"));
