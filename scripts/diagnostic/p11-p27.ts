// Étape 3C : pourquoi le REDMI A7 Pro 64 Go (146,89 €) est N°1 à 150 € (P11) et absent du trio à 350 € (P27).
// Isole l'effet du budget, puis celui de la priorité secondaire. Outil LOCAL, lecture seule.
import fs from "node:fs";
import { topChoices, type Answers, type CandidateModel } from "../../src/lib/engine";
import { AUDIT, auditAnswers } from "./audit27";
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const today = new Date(arg("date") ?? "2026-12-19T14:00:00Z");
const models = (JSON.parse(fs.readFileSync(arg("catalogue")!, "utf8")) as { models: CandidateModel[] }).models;
const show = (label: string, a: Answers) => {
  const all = topChoices(a, models, today, 40);
  const pos = all.findIndex((c) => c.model.id === "redmi-a7-pro");
  const a7 = all[pos];
  console.log(`${label} · prio ${a.priorities.join(">")} · budget ${a.budget}\n  trio : ${all.slice(0, 3).map((c) => `${c.model.name} ${c.config.storage_gb} Go ${c.total ?? c.shown} € (score ${c.score?.toFixed(3)})`).join(" › ")}\n  REDMI A7 Pro : ${pos < 0 ? "absent des admissibles" : `rang ${pos + 1}, ${a7.config.storage_gb} Go ${a7.total ?? a7.shown} €, score ${a7.score?.toFixed(3)}, contrib ${JSON.stringify(Object.fromEntries(Object.entries(a7.contrib ?? {}).map(([k, v]) => [k, Number(Number(v).toFixed(3))])))}`}`);
};
const p11 = auditAnswers(AUDIT.find((x) => x.id === "P11")!.q);
const p27 = auditAnswers(AUDIT.find((x) => x.id === "P27")!.q);
show("P11", p11);
show("P27", p27);
show("P27 au budget de P11 (effet du budget seul)", { ...p27, budget: p11.budget });
show("P27 sans priorité secondaire (effet de la priorité seule)", { ...p27, priorities: p27.priorities.slice(0, 1) });
show("P27 au budget de P11 et sans priorité secondaire", { ...p27, budget: p11.budget, priorities: p27.priorities.slice(0, 1) });
