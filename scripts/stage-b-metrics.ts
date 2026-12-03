/**
 * Indicateurs de fiabilité du catalogue visible (lecture seule) : npx tsx scripts/stage-b-metrics.ts [sortie.json]
 * Sert au tableau avant/après de l'étape B.
 */
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dbPath } from "../src/lib/db";
import { loadFacts } from "../src/lib/validation-data";
import { budgetOf } from "../src/lib/validation";

const db = new DatabaseSync(dbPath(), { readOnly: true });
const pub = loadFacts(db).filter((r) => r.publicNow);
const has = (r: (typeof pub)[number], cat: string) => r.evaluation.issues.some((i) => i.category === cat);
function stats(rows: typeof pub) {
  const st = (s: string) => rows.filter((r) => r.evaluation.status === s).length;
  return {
    fiches: rows.length,
    PUBLISHED: st("PUBLISHED"), PENDING: st("PENDING"), REVIEW: st("REVIEW"), REJECTED: st("REJECTED"),
    pretes_a_valider: rows.filter((r) => r.evaluation.issues.length === 1 && r.evaluation.issues[0].code === "validation").length,
    specs_verifiees: rows.filter((r) => !has(r, "specs")).length,
    photo_authentique_verifiee: rows.filter((r) => !has(r, "photo")).length,
    date_officielle: rows.filter((r) => !has(r, "source")).length,
    maj_os_documentees: rows.filter((r) => !has(r, "maj_os")).length,
    securite_documentee: rows.filter((r) => !has(r, "securite")).length,
    securite_24_mois_documentee: rows.filter((r) => !has(r, "securite") && !has(r, "support24")).length,
    prix_verifie: rows.filter((r) => r.evaluation.commercial === "prix_verifie").length,
  };
}
const inBudget = (r: (typeof pub)[number]) => ["200 à 300 €", "300 à 400 €"].includes(budgetOf(r.evaluation.price?.amount));
const out = { date: new Date().toISOString(), visible: stats(pub), budget_200_400: stats(pub.filter(inBudget)) };
const s = JSON.stringify(out, null, 1);
if (process.argv[2]) fs.writeFileSync(process.argv[2], s + "\n"); else console.log(s);
