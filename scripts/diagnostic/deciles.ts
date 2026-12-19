// Premier décile (p10) de chaque qualité sur l'échelle fixe, catalogue figé du 19-12-2026 : sert à fixer
// UNKNOWN_VALUE (weights.ts). Usage : npx tsx scripts/diagnostic/deciles.ts
import { PRIORITY_LABELS } from "../../src/lib/engine";
const PRIORITIES = Object.keys(PRIORITY_LABELS);
import { quality, type Answers, type Priority } from "../../src/lib/engine";
import { FIGE, catalogueFige } from "../../tests/fixtures/classement/profils";

const a: Answers = { budget: 2000, conditions: ["neuf"], priorities: ["photo"], os: "any" };
const out: Record<string, string> = {};
for (const p of PRIORITIES as Priority[]) {
  if (p === "prix") continue;
  const vals = catalogueFige()
    .map((m) => quality(p, { model: m, config: { ram_gb: m.configs[0]?.ram_gb ?? null }, total: null }, a, FIGE).value)
    .filter((v): v is number => v !== null).sort((x, y) => x - y);
  const q = (k: number) => vals[Math.floor(k * (vals.length - 1))];
  out[p] = `n=${vals.length} p10=${q(0.1).toFixed(2)} médiane=${q(0.5).toFixed(2)} min=${vals[0].toFixed(2)} max=${vals[vals.length - 1].toFixed(2)}`;
}
console.log(out);
