// Étape 3 bis : rejoue les 27 profils de l'audit sur UNE même copie, en mode normal et « prix vérifiés uniquement ».
// Pour chaque choix : rang, total connu ou non confirmé (livraison inconnue), prix daté, avertissements, et le
// changement de N°1 entre les deux modes. Outil LOCAL (lecture seule), jamais importé par le site. Poids inchangés.
// Usage : npx tsx scripts/diagnostic/audit27-modes.ts --catalogue=candidats.json --date=ISO --sortie=fichier.md [--avant=candidats.json]
import fs from "node:fs";
import path from "node:path";
import { topChoices, type Answers, type CandidateModel, type Choice } from "../../src/lib/engine";
import { AUDIT, auditAnswers } from "./audit27";

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const today = new Date(arg("date") ?? "2026-12-19T14:00:00Z");
const load = (f: string) => (JSON.parse(fs.readFileSync(f, "utf8")) as { models: CandidateModel[] }).models;
const models = load(arg("catalogue")!);
const before = arg("avant") ? load(arg("avant")!) : null;
const eur = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));

function cell(c: Choice): string {
  const nature = c.kind === "date" ? `prix daté ${c.dated ? c.dated.observedAt.slice(0, 10) : ""} ⚠ à confirmer`
    : c.total === null ? "⚠ livraison à vérifier · total non confirmé" : "total confirmé";
  const amount = c.kind === "date" && c.dated ? c.dated.amount : c.total ?? c.shown;
  return `${c.model.name} · ${c.config.storage_gb} Go · ${eur(amount)} € · ${c.offer.seller} · ${nature}${c.datedLead ? " · piste (aucun « moins cher »)" : ""}`;
}
const podium = (a: Answers, pool: CandidateModel[]) => topChoices(a, pool, today);

const out: string[] = [
  `# Étape 3 bis · 27 profils, mode normal et « prix vérifiés uniquement » (${today.toISOString().slice(0, 16)}Z)`, "",
  `Copie : \`${path.basename(arg("catalogue")!)}\`${before ? ` ; colonne « N°1 avant lot 03 » : \`${path.basename(arg("avant")!)}\` (même date, même moteur)` : ""}. Poids du moteur inchangés.`, "",
  "| Profil | Réponses | Normal : rang · modèle · capacité · montant · vendeur · nature | Prix vérifiés uniquement | N°1 change entre modes ? |" + (before ? " N°1 avant lot 03 |" : ""),
  "|---|---|---|---|---|" + (before ? "---|" : ""),
];
let changes = 0, unconfirmedWinners = 0;
for (const p of AUDIT) {
  const a = auditAnswers(p.q);
  const n = podium(a, models), v = podium({ ...a, verifiedOnly: true }, models);
  const diff = (n[0]?.model.id ?? "") !== (v[0]?.model.id ?? "");
  if (diff) changes++;
  if (n[0] && (n[0].total === null || n[0].kind === "date")) unconfirmedWinners++;
  const fmt = (l: Choice[]) => (l.length ? l.map((c, i) => `${i + 1}. ${cell(c)}`).join("<br>") : "aucun choix");
  const b = before ? podium(a, before)[0] : null;
  out.push(`| ${p.id} | ${p.note} | ${fmt(n)} | ${fmt(v)} | ${diff ? `**oui** : ${n[0]?.model.name ?? "—"} → ${v[0]?.model.name ?? "aucun"}` : "non"} |` + (before ? ` ${b ? `${b.model.name}${b.model.id !== n[0]?.model.id ? " **(changé)**" : ""}` : "—"} |` : ""));
}
out.push("", `Synthèse : N°1 différent entre les deux modes pour **${changes}** profil(s) ; N°1 du mode normal sans total confirmé (livraison inconnue ou prix daté) : **${unconfirmedWinners}**.`);
const file = arg("sortie");
if (file) fs.writeFileSync(file, out.join("\n") + "\n");
console.log(out.slice(-1)[0]);
