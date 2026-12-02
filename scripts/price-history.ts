/**
 * Complète data/sources/price-history.json avec les prix relevés dans la base (data/catalog.db).
 *
 * Pour chaque capacité et chaque état (neuf, reconditionné) : le prix le plus bas parmi les offres fiables du jour
 * (mêmes règles que le catalogue : en vente, relevée il y a moins de 7 jours, variante contrôlée, sans condition),
 * présenté comme partout sur le site (coût total si les frais sont connus, sinon prix affiché). La date enregistrée
 * est celle du relevé de l'offre, jamais la date d'exécution du script.
 *
 * Usage : npm run history:prices   (après « npm run refresh:offers »)
 */
import fs from "node:fs";
import path from "node:path";
import { openDb } from "../src/lib/db";
import { catalogPolicy, reliableOfferSql } from "../src/lib/catalog-policy";
import { priceStatus } from "../src/lib/price";
import { HISTORY_FILE, record, type History, type HistCondition } from "../src/lib/price-history";

const file = path.join(process.cwd(), HISTORY_FILE);
const history: History = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const db = openDb();

const offers = db.prepare(`SELECT o.config_id, o.condition, o.price, o.mandatory_fees, o.shipping, o.capacity_status, o.checked_at
  FROM offers o WHERE ${reliableOfferSql(catalogPolicy())}`).all() as unknown as {
  config_id: string; condition: string; price: number; mandatory_fees: number | null; shipping: number | null; capacity_status: string; checked_at: string;
}[];

// Meilleur prix par capacité, état et jour de relevé.
const best = new Map<string, { cfg: string; cond: HistCondition; date: string; amount: number }>();
for (const o of offers) {
  if (o.condition !== "neuf" && o.condition !== "reconditionne") continue;
  const date = o.checked_at.slice(0, 10);
  const amount = priceStatus(o).amount;
  const k = `${o.config_id}|${o.condition}|${date}`;
  const cur = best.get(k);
  if (!cur || amount < cur.amount) best.set(k, { cfg: o.config_id, cond: o.condition, date, amount });
}

let changed = 0;
for (const b of [...best.values()].sort((x, y) => x.date.localeCompare(y.date))) {
  if (record(history, b.cfg, b.cond, b.date, b.amount)) changed++;
}

// Une capacité par ligne, clés triées : un diff Git lisible d'un jour à l'autre.
const keys = Object.keys(history).sort();
fs.writeFileSync(file, `{\n${keys.map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(history[k])}`).join(",\n")}\n}\n`);
console.log(`Historique des prix : ${best.size} relevés lus, ${changed} séries mises à jour, ${keys.length} capacités suivies.`);
