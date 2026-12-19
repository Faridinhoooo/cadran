// Étape 3C : trace complète du score P14 (donnée brute → transformations → poids effectif → points), comparée au
// calcul linéaire « à la main » (bornes 35–85 h), sur plusieurs jeux de candidats. Outil LOCAL, lecture seule.
// Usage : npx tsx scripts/diagnostic/p14-trace.ts --date=ISO fichier1.json[=nom] fichier2.json[=nom] …
import fs from "node:fs";
import path from "node:path";
import { REVIEW_AUTONOMY_FACTOR, effectiveWeights, rank, scoreEntries, topChoices, type CandidateModel, type Entry } from "../../src/lib/engine";
import { SCALES } from "../../src/lib/weights";
import { AUDIT, auditAnswers } from "./audit27";

const today = new Date(process.argv.find((a) => a.startsWith("--date="))?.slice(7) ?? "2026-12-19T14:00:00Z");
const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const a = auditAnswers(AUDIT.find((x) => x.id === "P14")!.q);
const w = effectiveWeights(a);
const IDS = ["redmi-note-17-pro-max-5g", "redmi-note-15-pro-plus-5g"];
const r3 = (n: number | null | undefined) => (n == null ? "—" : n.toFixed(4));
const out: string[] = [`# Trace P14 (${today.toISOString().slice(0, 16)}Z)`, "", `Poids effectifs : ${JSON.stringify(w.quality)} ; profil : ${JSON.stringify(w.profile)}`, ""];

for (const spec of files) {
  const [file, name] = spec.split("=");
  const models = (JSON.parse(fs.readFileSync(file, "utf8")) as { models: CandidateModel[] }).models;
  out.push(`## ${name ?? path.basename(file)}`, "");
  out.push("| Modèle | autonomie EPREL (h) | avis autonomie | facteur presse | brut × facteur | linéaire sans presse (0,20) | valeur moteur | points autonomie | jeux (pts) | fluidité (pts) | taille (pts) | score moteur | somme script |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  const choices = topChoices(a, models, today, 6);
  for (const id of IDS) {
    const m = models.find((x) => x.id === id);
    if (!m) { out.push(`| ${id} | absent | | | | | | | | | | | |`); continue; }
    const c = choices.find((x) => x.model.id === id);
    const h = m.measured?.autonomy_h as number | undefined;
    const verdict = m.reviews?.autonomie?.verdict ?? null;
    const sign = verdict === "tres_bon" ? 1 : verdict === "faible" ? -1 : 0;
    const press = 1 + REVIEW_AUTONOMY_FACTOR * sign;
    const lin = h == null ? null : Math.min(1, Math.max(0, (h - SCALES.autonomie.min) / (SCALES.autonomie.max - SCALES.autonomie.min))) * (w.quality.autonomie ?? 0);
    const ct = c?.contrib ?? {};
    const sum = Object.values(ct).reduce((t: number, v) => t + Number(v ?? 0), 0);
    out.push(`| ${m.name} | ${h ?? "—"} | ${verdict ?? "aucun"} | ${press} | ${h == null ? "—" : (h * press).toFixed(2)} | ${r3(lin)} | ${r3(c?.norms?.autonomie)} | ${r3(ct.autonomie)} | ${r3(ct.jeux)} | ${r3(ct.fluidite)} | ${r3(ct.taille)} | ${r3(c?.score)} | ${r3(sum)} |`);
  }
  // Indépendance vis-à-vis des autres candidats : même score avec et sans un candidat dominé.
  const pool = models.filter((m) => IDS.includes(m.id) || m.id === "redmi-15-5g");
  const small = topChoices(a, pool, today, 3).map((c) => `${c.model.name} ${r3(c.score)}`).join(" › ");
  const smaller = topChoices(a, pool.filter((m) => m.id !== "redmi-15-5g"), today, 3).map((c) => `${c.model.name} ${r3(c.score)}`).join(" › ");
  out.push("", `Avec un candidat dominé (REDMI 15 5G) : ${small}`, `Sans lui : ${smaller}`, "");
}
void rank; void scoreEntries; void ({} as Entry);
const file = process.argv.find((x) => x.startsWith("--sortie="))?.slice(9);
if (file) fs.writeFileSync(file, out.join("\n") + "\n");
console.log(out.join("\n"));
