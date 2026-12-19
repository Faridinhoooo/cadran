// P28 (cas C) : contributions du Galaxy S26 et du S26 FE, avec et sans « compact », avec et sans l'usage « travail »,
// et valeur marginale de 1 h d'autonomie, 7 mois de suivi et 320 € d'écart. Aucun gagnant codé en dur.
// Usage : npx tsx scripts/diagnostic/p28.ts > ../PickJust-diagnostic-classement/etape2-P28.md
import { effectiveWeights, topChoices, type Answers } from "../../src/lib/engine";
import { explainChoices } from "../../src/lib/explain";
import { SCALES } from "../../src/lib/weights";
import { contributions, podiumPool } from "./trace";
import { CAS, FIGE, poolOf } from "../../tests/fixtures/classement/profils";

const C = CAS.find((c) => c.id === "C-compact")!;
const models = poolOf(C);
const variants: [string, Answers][] = [
  ["compact + travail (profil C d'origine)", C.answers],
  ["compact, sans travail", { ...C.answers, usages: [] }],
  ["sans format, avec travail", { ...C.answers, size: null }],
  ["sans format, sans travail", { ...C.answers, size: null, usages: [] }],
];
const L: string[] = ["# P28 — Galaxy S26 contre Galaxy S26 FE (moteur de l'étape 2, catalogue figé au 19-12-2026)", ""];
for (const [label, a] of variants) {
  const rows = contributions(a, podiumPool(a, models, FIGE), FIGE).rows.filter((r) => /samsung-galaxy-s26(-fe)?$/.test(r.modelId));
  const top = topChoices(a, models, FIGE);
  L.push(`## ${label}`, "", `Podium : ${top.map((c) => c.model.name).join(" · ")}`, "");
  const w = effectiveWeights(a);
  L.push(`Poids effectifs : ${Object.entries(w.quality).map(([q, v]) => `${q} ${v!.toFixed(3)} (${w.sources[q as keyof typeof w.sources]!.join("+")})`).join(" · ")}${Object.entries(w.profile).map(([k, v]) => ` · ${k} ${v!.toFixed(3)}`).join("")}${w.covered.length ? ` · sans double contribution : ${w.covered.map((c) => `${c.from}→${c.quality}`).join(", ")}` : ""}`, "");
  L.push("| Modèle | Prix | " + rows[0].qualities.map((q) => q.q).join(" | ") + rows[0].profile.map((p) => ` | ${p.k}`).join("") + " | Score |");
  L.push("|---|---|" + rows[0].qualities.map(() => "---").join("|") + rows[0].profile.map(() => "|---").join("") + "|---|");
  for (const r of rows) L.push(`| ${r.name} | ${r.total} € | ${r.qualities.map((q) => `${q.raw} → ${q.value} = **${q.points}**`).join(" | ")}${r.profile.map((p) => ` | ${p.value} = **${p.points}**`).join("")} | **${r.score}** |`);
  const i26 = top.findIndex((c) => c.model.id === "samsung-galaxy-s26"), ife = top.findIndex((c) => c.model.id === "samsung-galaxy-s26-fe");
  if (i26 >= 0 && ife >= 0) {
    const ex = explainChoices(top, a, FIGE).items;
    const first = Math.min(i26, ife);
    L.push("", `Texte affiché pour ${top[first].model.name} (N°${first + 1}) : « ${ex[first].lead} ${ex[first].versus ?? ""} »`);
  }
  L.push("");
}
const w = effectiveWeights(C.answers);
const perHour = (w.quality.autonomie ?? 0) / (SCALES.autonomie.max - SCALES.autonomie.min);
const perMonth = (w.quality.longevite ?? 0) / SCALES.longevite.max;
L.push("## Ce que valent les écarts (profil C)", "",
  `- 1 h d'autonomie mesurée : ${perHour.toFixed(4)} point (poids autonomie ${w.quality.autonomie} × 1/50 de l'échelle). En 4.20.22, cette même heure valait tout l'écart disponible sur le critère entre les candidats.`,
  `- 7 mois de suivi de sécurité : ${(7 * perMonth).toFixed(4)} point (poids longévité ${w.quality.longevite} × 7/84).`,
  "- 320 € d'écart : 0 point. Le prix n'est ni une priorité ni le mode économie dans ce profil ; il ne sert qu'à départager deux scores égaux.",
  "- Format compact (préférence) : le S26 (6,3″) est dans le format, le FE (6,7″) à 0,4″ au-delà de la borne : 1 contre 0,2 sur la part « taille » du profil.");
console.log(L.join("\n"));
