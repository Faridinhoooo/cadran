import fs from "node:fs";
import path from "node:path";
import { normalizeChip, type ChipMeasures } from "./chips";

type File = { mesures: ChipMeasures };
let cache: File | null = null;
const read = (): File => (cache ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "chip-scores.json"), "utf8")));

const SOURCES: Record<string, string> = { g: "garumax.com", "9": "91mobiles.com", k: "kakuyasu-sim.jp", r: "résultats recoupés (91mobiles, Beebom, TechARP)" };

/** Mesure AnTuTu v11 d'une puce : source lisible, ou estimation (code « e ») faute de mesure publiée. */
export function chipMeasure(raw: unknown): { estimated: boolean; source: string | null } | null {
  const name = normalizeChip(raw);
  const m = name ? read().mesures[name] : undefined;
  if (!m) return null;
  const code = m[2] ?? "";
  const estimated = code.includes("e");
  const src = [...code].map((c) => SOURCES[c]).filter(Boolean).join(", ");
  return { estimated, source: src ? `AnTuTu v11, ${src}` : null };
}

/** Puce la mieux mesurée du marché (hors estimations), toutes marques : référence évolutive de la comparaison. */
export function marketReference(): string | null {
  const best = Object.entries(read().mesures).filter(([, m]) => !(m[2] ?? "").includes("e")).sort((a, b) => b[1][0] - a[1][0])[0];
  return best ? best[0] : null;
}
