// Vérifie que le numéro de version (package.json) a augmenté quand des fichiers du site ont changé.
// Usage : node scripts/check-version.mjs <commit de référence>
// Règle complète : AGENTS.md. Le commit automatique de l'historique des prix n'exige aucun changement.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const base = process.argv[2];
if (!base || /^0+$/.test(base)) {
  console.log("Pas de commit de référence : vérification du numéro de version ignorée.");
  process.exit(0);
}

const git = (cmd) => execSync(`git ${cmd}`, { encoding: "utf8" }).trim();
const IGNORED = [/^data\/sources\/price-history\.json$/, /\.md$/];
const changed = git(`diff --name-only ${base} HEAD`).split("\n").filter(Boolean).filter((f) => !IGNORED.some((r) => r.test(f)));
if (!changed.length) {
  console.log("Aucun fichier du site modifié : pas de changement de version requis.");
  process.exit(0);
}

const parse = (v) => String(v).split(".").map(Number);
const before = JSON.parse(git(`show ${base}:package.json`)).version;
const after = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const [a, b] = [parse(before), parse(after)];
const greater = a.length === 3 && b.length === 3 && b.every(Number.isInteger) && (b[0] - a[0] || b[1] - a[1] || b[2] - a[2]) > 0;

if (!greater) {
  console.error(`::error::Numéro de version inchangé ou en baisse (${before} → ${after}) alors que ${changed.length} fichier(s) du site ont changé.`);
  console.error("Augmente le champ \"version\" de package.json selon la règle d'AGENTS.md (correction : 3e chiffre ; nouveauté : 2e chiffre).");
  process.exit(1);
}
console.log(`Version ${before} → ${after} : OK.`);
