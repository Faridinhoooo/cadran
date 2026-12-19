/**
 * Diagnostic du classement — outil LOCAL, jamais importé par le site.
 *
 * Rejoue des profils avec le vrai moteur et écrit une trace lisible : candidats, exclusions, variantes, prix et
 * fraîcheur, provenance des données, contributions au score, ordre final, textes affichés, comparaisons en retirant
 * un facteur. Le rapport est écrit HORS du dépôt par défaut (dossier privé voisin), pour ne jamais être publié.
 *
 * Usage (depuis la racine du dépôt) :
 *   npx tsx scripts/diagnostic-classement.ts                       # cas A à G, catalogue figé du 19-12-2026
 *   npx tsx scripts/diagnostic-classement.ts --cas=C-compact,C-libre
 *   npx tsx scripts/diagnostic-classement.ts --url="budget=400&etat=neuf&prio=photo&os=android&usages=photo"
 *   npx tsx scripts/diagnostic-classement.ts --sortie=../mon-rapport.md
 */
import fs from "node:fs";
import path from "node:path";
import { parseAnswers } from "../src/lib/answers";
import { trace, renderTrace } from "./diagnostic/trace";
import { CAS, FIGE, catalogueFige, poolOf } from "../tests/fixtures/classement/profils";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = arg("sortie") ?? path.join("..", "PickJust-diagnostic-classement", `trace-${FIGE.toISOString().slice(0, 10)}.md`);
const only = arg("cas")?.split(",");
const url = arg("url");

const parts: string[] = [
  `# Trace du classement PickJust — catalogue figé au ${FIGE.toISOString().slice(0, 10)}`, "",
  "Outil local (scripts/diagnostic-classement.ts). Moteur réel, aucun poids inventé. « reconstituée » : offre recréée depuis l'historique des prix (frais supposés nuls). « fictif » : téléphone inventé pour isoler une règle.",
  "Colonnes : une par qualité pesée (origine du poids · poids effectif) : valeur brute → valeur sur l'échelle fixe (ou « inconnu » et valeur prudente retenue) = points _(couverture)_. Parts du profil : valeur = points. Score = somme.", "",
];
if (url) {
  const a = parseAnswers(Object.fromEntries(new URLSearchParams(url)));
  if (!a) throw new Error("URL de résultats invalide (budget manquant ?)");
  parts.push(renderTrace(`URL · ${url}`, trace(a, catalogueFige(), FIGE), FIGE, 12));
} else {
  for (const c of CAS.filter((x) => !only || only.includes(x.id))) parts.push(renderTrace(`${c.id} — ${c.titre}`, trace(c.answers, poolOf(c), FIGE), FIGE));
}
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, parts.join("\n"));
console.log(`Trace écrite : ${path.resolve(out)}`);
