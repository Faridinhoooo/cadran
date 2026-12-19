/**
 * Import local de relevés de prix depuis un CSV (étape 3) : prévisualisation, contrôles automatiques, validation
 * explicite, journal des erreurs, mise en attente des lignes ambiguës, retour arrière.
 *
 * Modèle de fichier : docs/modele-releves-prix.csv (séparateur « ; », une ligne par constat, UTF-8).
 * Colonnes : modele;capacite_go;ram_go;libelle_variante;etat;grade;vendeur;plateforme;url;pays;devise;prix_ttc;
 *            livraison;frais_obligatoires;stock;type_prix;conditions;valable_jusqu_au;constate_le;methode;source;preuve;variante_controlee;lot
 *  - livraison / frais_obligatoires : nombre, ou vide = INCONNU (jamais 0 par défaut) ;
 *  - constate_le : instant du constat, ISO 8601 avec fuseau (ex. 2026-12-19T10:42:00+01:00) — jamais la date d'import ;
 *  - type_prix : comptant | conditionnel | reprise | forfait | coupon ; variante_controlee : oui | non.
 *
 * Usage :
 *   npx tsx scripts/prix/import-csv.ts fichier.csv              → prévisualisation (rien n'est écrit)
 *   npx tsx scripts/prix/import-csv.ts fichier.csv --valider    → écrit les lignes conformes (sauvegarde préalable)
 *   npx tsx scripts/prix/import-csv.ts --annuler                → restaure le registre d'avant le dernier import
 * Puis : npm run refresh:offers (ou npx tsx scripts/prix/charger.ts) pour recharger la base locale.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { PriceObservation } from "../../src/lib/dated-prices";
import { checkObservation, flag, mergeObservations, readSources, readStore, rollback, writeJournal, writePending, writeStore } from "./lib";

export const CSV_COLUMNS = ["modele", "capacite_go", "ram_go", "libelle_variante", "etat", "grade", "vendeur", "plateforme", "url", "pays", "devise", "prix_ttc",
  "livraison", "frais_obligatoires", "stock", "type_prix", "conditions", "valable_jusqu_au", "constate_le", "methode", "source", "preuve", "variante_controlee", "lot"] as const;

/** Lecture CSV « ; » avec guillemets (les champs peuvent contenir « ; »). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [], field = "", quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ";") { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; cur.push(field); field = ""; if (cur.some((x) => x !== "")) rows.push(cur); cur = []; }
    else field += c;
  }
  cur.push(field); if (cur.some((x) => x !== "")) rows.push(cur);
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const numOrNull = (s: string) => (s === "" ? null : Number(s.replace(",", ".")));

/** Ligne CSV → relevé (aucune valeur devinée : un champ vide reste inconnu). */
export function rowToObservation(r: Record<string, string>, importedAt: string): PriceObservation {
  const observedAt = Number.isFinite(Date.parse(r.constate_le)) ? new Date(r.constate_le).toISOString() : r.constate_le;
  const storage = Number(r.capacite_go);
  const sellerKey = (r.vendeur || "?").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: `csv:${r.source}:${r.modele}-${storage}:${r.etat}:${sellerKey}@${observedAt}`,
    modelId: r.modele, storageGb: storage, ramGb: numOrNull(r.ram_go ?? ""), variantLabel: r.libelle_variante || null,
    condition: r.etat as PriceObservation["condition"], grade: r.grade || null, seller: r.vendeur, platform: r.plateforme || null, url: r.url,
    country: r.pays || "", currency: r.devise || "", price: Number((r.prix_ttc ?? "").replace(",", ".")),
    shipping: numOrNull(r.livraison ?? ""), mandatoryFees: numOrNull(r.frais_obligatoires ?? ""),
    stock: (r.stock || "inconnu") as PriceObservation["stock"], offerType: (r.type_prix || "comptant") as PriceObservation["offerType"],
    conditions: r.conditions || null, validUntil: r.valable_jusqu_au || null, observedAt, importedAt,
    method: (r.methode || "manuel") as PriceObservation["method"], sourceId: r.source, proof: r.preuve,
    variantCheck: r.variante_controlee === "oui" ? "ok" : "incertaine", lot: r.lot || null,
  };
}

if (process.argv[1]?.endsWith("import-csv.ts")) {
  if (flag("annuler")) {
    const r = rollback();
    console.log(r ? `Registre restauré depuis ${r}` : "Aucune sauvegarde à restaurer.");
    process.exit(0);
  }
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) { console.error("Indique un fichier CSV (modèle : docs/modele-releves-prix.csv)."); process.exit(1); }
  const now = new Date();
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  const missingCols = CSV_COLUMNS.filter((c) => rows.length && !(c in rows[0]));
  if (missingCols.length) { console.error(`Colonnes manquantes : ${missingCols.join(", ")}`); process.exit(1); }
  const dbPath = process.env.CATALOG_DB ?? path.join(process.cwd(), "data", "catalog.db");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const knownModels = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((x) => x.id));
  const knownConfigs = new Set((db.prepare("SELECT id FROM configs").all() as { id: string }[]).map((x) => x.id));
  const store = readStore();
  const sources = readSources();
  const obs = rows.map((r) => rowToObservation(r, now.toISOString()));
  const ok: PriceObservation[] = [], journal: { id: string; statut: string; raisons: string[] }[] = [], pending: { observation: PriceObservation; raisons: string[] }[] = [];
  const inFile = new Set<string>();
  for (const o of obs) {
    if (inFile.has(o.id)) { journal.push({ id: o.id, statut: "refusé", raisons: ["doublon dans le fichier"] }); continue; }
    inFile.add(o.id);
    const c = checkObservation(o, { sources, knownModels, knownConfigs, now, peers: [...store.observations, ...obs] });
    if (!c.ok) journal.push({ id: o.id, statut: "refusé", raisons: c.errors });
    else if (c.pending.length) { pending.push({ observation: o, raisons: c.pending }); journal.push({ id: o.id, statut: "en attente", raisons: c.pending }); }
    else ok.push(o);
  }
  const { added, duplicates } = mergeObservations(store, ok);
  console.log("Prévisualisation :");
  for (const o of added) console.log(`  + ${o.modelId} ${o.storageGb} Go ${o.condition} · ${o.seller} · ${o.price} € (+ livraison ${o.shipping ?? "inconnue"}) · constaté ${o.observedAt}`);
  for (const j of journal) console.log(`  ${j.statut === "refusé" ? "✗" : "?"} ${j.id} : ${j.raisons.join(" ; ")}`);
  console.log(`Lignes : ${rows.length} · conformes nouvelles : ${added.length} · déjà présentes : ${duplicates} · en attente : ${pending.length} · refusées : ${journal.filter((j) => j.statut === "refusé").length}`);
  const jf = writeJournal("import-csv", journal);
  console.log(`Journal : ${path.relative(process.cwd(), jf)}`);
  if (flag("valider")) {
    store.observations.push(...added);
    const b = writeStore(store);
    if (pending.length) writePending(pending);
    console.log(`ÉCRIT : ${added.length} relevé(s)${b ? ` ; sauvegarde ${path.relative(process.cwd(), b)} (retour arrière : --annuler)` : ""}.`);
  } else console.log("Simulation : rien n'est écrit. Relancer avec --valider pour intégrer les lignes conformes.");
}
