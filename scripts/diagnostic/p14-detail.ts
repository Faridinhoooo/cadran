// Étape 3 bis : détail P14 (contributions par qualité, GPU, endurance) et sensibilité à la livraison. Outil LOCAL.
// Usage : npx tsx scripts/diagnostic/p14-detail.ts --catalogue=candidats.json --date=ISO
import fs from "node:fs";
import { topChoices, type CandidateModel } from "../../src/lib/engine";
import { AUDIT, auditAnswers } from "./audit27";
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const today = new Date(arg("date") ?? "2026-12-19T14:00:00Z");
const models = (JSON.parse(fs.readFileSync(arg("catalogue")!, "utf8")) as { models: CandidateModel[] }).models;
const p = AUDIT.find((x) => x.id === "P14")!;
const a = auditAnswers(p.q);
console.log("P14 :", p.q, JSON.stringify({ budget: a.budget, prio: a.priorities, usage: a.usage }));
for (const mode of [false, true]) {
  const c = topChoices({ ...a, verifiedOnly: mode }, models, today, 4);
  console.log(mode ? "\n— prix vérifiés uniquement" : "— normal");
  for (const x of c) {
    const sp = x.model.specs as Record<string, unknown>;
    console.log(`${x.model.name} · ${x.total ?? `${x.shown} (total non confirmé)`} · score ${x.score?.toFixed(3)} · contrib ${JSON.stringify(Object.fromEntries(Object.entries(x.contrib ?? {}).map(([k, v]) => [k, Math.round(Number(v) * 1000) / 1000])))} · gpu ${sp.chip_gaming} · endurance ${JSON.stringify((x.model as { autonomy_h?: number }).autonomy_h ?? (x.model.measured as Record<string, unknown> | undefined)?.autonomy_h ?? null)}`);
  }
}
// Sensibilité : si la livraison Boulanger du N°1 coûtait 0,01 € à 10 €, le N°1 reste-t-il admissible et devant ?
const top = topChoices(a, models, today)[0];
for (const fee of [0, 0.01, 4.99, 7.99]) {
  const pool = models.map((m) => m.id !== top.model.id ? m : { ...m, configs: m.configs.map((c) => ({ ...c, offers: c.offers.map((o) => (o.id === top.offer.id ? { ...o, shipping: fee } : o)) })) });
  const c = topChoices(a, pool, today)[0];
  console.log(`livraison ${fee} € → N°1 ${c?.model.name} (${c?.total ?? c?.shown})`);
}
