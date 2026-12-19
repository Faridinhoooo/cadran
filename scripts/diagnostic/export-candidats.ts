// Étape 3 : exporte les candidats du moteur (offres + relevés datés) d'une base locale, au format du catalogue figé,
// pour rejouer l'audit des 27 profils sur l'état « après remplissage ». Outil LOCAL, jamais importé par le site.
// Usage : CATALOG_DB=… node --conditions=react-server --import tsx scripts/diagnostic/export-candidats.ts --sortie=fichier.json
import fs from "node:fs";
import * as q from "../../src/lib/queries";

const out = process.argv.find((a) => a.startsWith("--sortie="))?.slice(9) ?? "candidats.json";
const models = q.candidates().map((m) => ({ ...m, storages: m.configs.map((c) => c.storage_gb), minNew: null, minRefurb: null, priceNote: null, thumb: null }));
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), source: process.env.CATALOG_DB ?? "data/catalog.db", models }));
console.log(`${models.length} candidats, ${models.reduce((n, m) => n + m.configs.reduce((k, c) => k + (c.observations?.length ?? 0), 0), 0)} relevés rattachés → ${out}`);
