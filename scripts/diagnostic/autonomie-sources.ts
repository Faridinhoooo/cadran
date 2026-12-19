// Étape 3 · §0.5 : sources et protocoles des heures d'autonomie comparées sur les podiums des 27 profils.
// Lecture seule : catalogue figé, relevé EPREL, endurance des duels, avis des tests. Aucun poids modifié.
// Usage : npx tsx scripts/diagnostic/autonomie-sources.ts [--catalogue=…] [--sortie=…]
import fs from "node:fs";
import path from "node:path";
import { topChoices } from "../../src/lib/engine";
import { AUDIT, auditAnswers } from "./audit27";
import type { Model } from "./trace";

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const catalogPath = arg("catalogue") ?? path.join(__dirname, "../../tests/fixtures/classement/catalogue-2026-12-19.json");
const today = new Date("2026-12-19T12:00:00Z");
const models = (JSON.parse(fs.readFileSync(catalogPath, "utf8")) as { models: Model[] }).models;
const eprel = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/sources/eprel-releve.json"), "utf8")).models as Record<string, { checked_at: string; values: { autonomy_h?: number; battery_mah?: number } }>;
const duel = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/sources/duel-endurance.json"), "utf8")) as Record<string, { source: string; protocol: string; web?: number; video?: number }>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

const seen = new Map<string, Set<string>>();
for (const p of AUDIT.filter((a) => a.id !== "P22")) {
  const answers = auditAnswers(p.q);
  for (const c of topChoices(answers, models as never, today)) {
    const id = c.model.id;
    (seen.get(id) ?? seen.set(id, new Set()).get(id)!).add(p.id);
  }
}
const rows: string[] = [];
let mes = 0, est = 0, dis = 0;
for (const [id, profils] of [...seen].sort()) {
  const m = models.find((x) => x.id === id)!;
  const h = num(m.measured.autonomy_h), mah = num(m.specs.battery_mah);
  const e = eprel[id]?.values;
  const verdict = (m.reviews as Record<string, { verdict?: string }> | undefined)?.autonomie?.verdict ?? "—";
  const src = h !== null ? `mesure : ${h} h, étiquette énergie UE (EPREL${eprel[id] ? `, relevé du ${eprel[id].checked_at}` : ""})` : mah !== null ? `ESTIMATION : ${mah} mAh × 0,0103 × 0,9 = ${(mah * 0.0103 * 0.9).toFixed(1)} h` : "inconnue";
  if (h !== null) mes++; else est++;
  const notes: string[] = [];
  if (e?.autonomy_h != null && h !== null && Math.abs(e.autonomy_h - h) > 0.5) notes.push(`EPREL ${e.autonomy_h} h ≠ fiche ${h} h`);
  if (h !== null && h >= 60 && verdict === "faible") notes.push("étiquette élevée mais tests « faible »");
  if (h !== null && h < 45 && verdict === "tres_bon") notes.push("étiquette basse mais tests « très bonne »");
  if (h === null && verdict !== "—") notes.push(`estimation ; avis des tests « ${verdict} » appliqué à ±15 % seulement`);
  if (duel[id]) notes.push(`2e protocole ${duel[id].source} : web ${duel[id].web ?? "?"} min, vidéo ${duel[id].video ?? "?"} min (non utilisé dans le score)`);
  if (notes.some((n) => /≠|mais/.test(n))) dis++;
  rows.push(`| ${m.name} | ${[...profils].join(", ")} | ${src} | ${verdict} | ${notes.join(" ; ") || "—"} |`);
}
const out = [
  "# Étape 3 · §0.5 Sources et protocoles de l'autonomie (podiums des 27 profils, catalogue figé du 19-12-2026)", "",
  "Protocole du score : heures de l'étiquette énergie UE (EPREL, cycle d'endurance commun à toutes les marques). Sans étiquette : **estimation** d'après la capacité (0,0103 h/mAh, médiane EPREL, minorée de 10 % pour qu'une estimation ne dépasse jamais une mesure équivalente). Avis des tests publiés : ±15 % seulement si au moins deux tests concordent. Une estimation n'est jamais présentée comme une faiblesse mesurée (trace : « _(estimation)_ »).", "",
  `Modèles présents sur au moins un podium : ${seen.size} · autonomie mesurée : ${mes} · estimée : ${est} · désaccords signalés : ${dis}.`, "",
  "| Modèle | Profils | Autonomie retenue (source, protocole) | Avis des tests | Désaccords et autres sources conservés |", "|---|---|---|---|---|", ...rows, "",
  "Changements de vainqueur sensibles aux seuils : voir `etape3-sensibilite.md` (§1 taille, §2 préférences, §4 données masquées, §5 indice jeux).", "",
];
const file = arg("sortie");
if (file) { fs.writeFileSync(file, out.join("\n")); console.log(`Écrit : ${file}`); } else console.log(out.join("\n"));
