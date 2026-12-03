/**
 * Bilan du statut éditorial (étape A) : npx tsx scripts/validation-report.ts [fichier.md]
 * Lecture seule. Sans fichier, écrit le bilan sur la sortie standard.
 */
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dbPath } from "../src/lib/db";
import { loadFacts } from "../src/lib/validation-data";
import { BUDGETS, budgetOf, CATEGORY_LABEL, COMMERCIAL_LABEL, NATURE_LABEL, remainingFixes, type Category, type Nature } from "../src/lib/validation";

const db = new DatabaseSync(dbPath(), { readOnly: true });
const rows = loadFacts(db);
const pub = rows.filter((r) => r.publicNow);
const out: string[] = [];
const p = (s = "") => out.push(s);
const count = <T,>(xs: T[], f: (x: T) => string) => xs.reduce<Record<string, number>>((a, x) => ((a[f(x)] = (a[f(x)] ?? 0) + 1), a), {});

p(`# Bilan étape A — statut éditorial (${new Date().toISOString().slice(0, 10)})`);
p();
p(`Modèles en base (hors marques exclues) : ${rows.length}. Publiés aujourd'hui sur le site : ${pub.length}.`);
p();
p("## Statuts calculés");
p("| Statut | Tous les modèles | Parmi les publiés aujourd'hui |");
p("|---|---|---|");
const sa = count(rows, (r) => r.evaluation.status), sp = count(pub, (r) => r.evaluation.status);
for (const s of ["PUBLISHED", "PENDING", "REVIEW", "REJECTED"]) p(`| ${s} | ${sa[s] ?? 0} | ${sp[s] ?? 0} |`);
p();
p("## Problèmes sur les fiches publiées aujourd'hui (nombre de modèles concernés)");
p("| Catégorie | Manquant | Non vérifié | Incorrect ou contradictoire | Non conforme | Modèles concernés |");
p("|---|---|---|---|---|---|");
for (const c of Object.keys(CATEGORY_LABEL) as Category[]) {
  const by = (n: Nature) => pub.filter((r) => r.evaluation.issues.some((i) => i.category === c && i.nature === n)).length;
  const any = pub.filter((r) => r.evaluation.issues.some((i) => i.category === c)).length;
  p(`| ${CATEGORY_LABEL[c]} | ${by("manquant")} | ${by("non_verifie")} | ${by("incorrect")} | ${by("non_conforme")} | ${any} |`);
}
p();
p("## Détail par motif (fiches publiées aujourd'hui)");
const motifs = new Map<string, { n: number; nature: Nature; cat: Category }>();
for (const r of pub) for (const i of r.evaluation.issues) {
  const k = `${i.code}|${i.nature}`;
  const e = motifs.get(k) ?? { n: 0, nature: i.nature, cat: i.category };
  e.n++; motifs.set(k, e);
}
p("| Motif | Nature | Catégorie | Modèles |");
p("|---|---|---|---|");
for (const [k, v] of [...motifs].sort((a, b) => b[1].n - a[1].n)) p(`| ${k.split("|")[0]} | ${NATURE_LABEL[v.nature]} | ${CATEGORY_LABEL[v.cat]} | ${v.n} |`);
p();
p("## Disponibilité commerciale (indépendante du statut)");
const cp = count(pub, (r) => r.evaluation.commercial);
for (const [k, v] of Object.entries(cp)) p(`- ${COMMERCIAL_LABEL[k as keyof typeof COMMERCIAL_LABEL]} : ${v}`);
p();
p("## Corrections restantes par fiche publiée aujourd'hui");
const fx = count(pub, (r) => String(remainingFixes(r.evaluation)));
p(Object.entries(fx).sort((a, b) => +a[0] - +b[0]).map(([k, v]) => `${k} correction(s) : ${v}`).join(" · "));
p();
p("## Priorités par budget (fiches publiées aujourd'hui, les plus proches d'une validation complète)");
p("Budget : prix neuf vérifié le plus bas ; à défaut, dernier prix relevé (marqué « obsolète »).");
for (const [label] of [...BUDGETS, ["Prix inconnu"] as const]) {
  const list = pub.filter((r) => budgetOf(r.evaluation.price?.amount) === label && r.evaluation.status !== "REJECTED")
    .sort((a, b) => remainingFixes(a.evaluation) - remainingFixes(b.evaluation) || (b.release_date ?? "").localeCompare(a.release_date ?? ""));
  p();
  p(`### ${label} (${list.length} modèles non rejetés)`);
  for (const r of list.slice(0, 8)) {
    const e = r.evaluation;
    p(`- **${r.name}** — ${remainingFixes(e)} correction(s)${e.price ? ` · ${e.price.amount} €${e.price.verified ? "" : " (obsolète)"}` : ""} : ${e.issues.filter((i) => i.category !== "validation").map((i) => i.label).join(" ; ") || "prêt à valider"}`);
  }
}
p();
p("## Rejetés parmi les publiés aujourd'hui");
for (const r of pub.filter((x) => x.evaluation.status === "REJECTED")) p(`- ${r.name} : ${r.evaluation.issues.filter((i) => i.nature === "non_conforme").map((i) => i.label).join(" ; ")}`);

const file = process.argv[2];
if (file) { fs.writeFileSync(file, out.join("\n") + "\n"); console.log(`Bilan écrit : ${file}`); }
else console.log(out.join("\n"));
