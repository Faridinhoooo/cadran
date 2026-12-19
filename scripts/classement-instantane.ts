/**
 * Instantané figé du catalogue pour le diagnostic du classement et les tests de non-régression.
 *
 * Outil LOCAL : jamais importé par le site. Il écrit un fichier JSON autonome (aucune base nécessaire ensuite) :
 *  - modèles publiés, caractéristiques annoncées et mesurées, suivi logiciel, avis des tests, 5G : base locale
 *    (data/catalog.db, mêmes requêtes que le site : src/lib/queries.ts) ;
 *  - offres : la base locale est périmée (relevés du 12-12-2026), les offres sont donc RECONSTITUÉES :
 *      1. offres vérifiées à la main (data/sources/offers-manual.json), telles quelles ;
 *      2. pour les autres capacités, dernier prix de l'historique publié (data/sources/price-history.json), avec
 *         vendeur « Relevé reconstitué (historique des prix) », frais et livraison supposés à 0 €, relevé daté du
 *         dernier jour où ce prix a été vu. Ces offres sont marquées `reconstituee: true`.
 *
 * Usage (depuis la racine du dépôt) :
 *   node --conditions=react-server --import tsx scripts/classement-instantane.ts --date=2026-12-19T12:00:00Z \
 *     --historique=chemin/price-history.json --sortie=tests/fixtures/classement/catalogue-2026-12-19.json
 */
import fs from "node:fs";
import path from "node:path";
import * as q from "../src/lib/queries";
import { OFFER_MAX_AGE_DAYS, type CandidateModel, type OfferLite } from "../src/lib/engine";
import type { History } from "../src/lib/price-history";

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const date = arg("date", "2026-12-19T12:00:00Z");
const historyFile = arg("historique", path.join("data", "sources", "price-history.json"));
const out = arg("sortie", path.join("tests", "fixtures", "classement", `catalogue-${date.slice(0, 10)}.json`));
const today = new Date(date);

const history = JSON.parse(fs.readFileSync(historyFile, "utf8")) as History;
const manual = (JSON.parse(fs.readFileSync(path.join("data", "sources", "offers-manual.json"), "utf8")) as { offers: Record<string, unknown>[] }).offers;

export interface FrozenOffer extends OfferLite { reconstituee?: boolean; source?: string }
export interface FrozenModel extends CandidateModel {
  storages: number[];
  minNew: number | null;
  minRefurb: number | null;
  priceNote: null;
  thumb: null;
}

const pub = q.publicationSecurity();
const summaries = q.catalogSummaries();
const net = new Map(summaries.map((m) => [m.id, m.net5g]));
const models: FrozenModel[] = [];
let manualUsed = 0, rebuilt = 0;
for (const s of summaries) {
  const sp = q.specsFor(s.id);
  // Comme l'import (scripts/import.ts › runOfferSource) : une offre crée sa capacité « <modèle>-<capacité> » si elle manque.
  const known = q.configsFor(s.id).map((c) => ({ id: c.id, storage_gb: c.storage_gb, ram_gb: c.ram_gb }));
  for (const o of manual.filter((x) => x.modelId === s.id))
    if (!known.some((c) => c.storage_gb === o.storageGb)) known.push({ id: `${s.id}-${o.storageGb}`, storage_gb: Number(o.storageGb), ram_gb: null });
  for (const key of Object.keys(history).filter((k) => k.startsWith(`${s.id}-`))) {
    const gb = Number(key.slice(s.id.length + 1));
    if (Number.isInteger(gb) && !known.some((c) => c.id === key)) known.push({ id: key, storage_gb: gb, ram_gb: null });
  }
  known.sort((a, b) => a.storage_gb - b.storage_gb);
  const configs = known.map((c) => {
    const offers: FrozenOffer[] = [];
    for (const o of manual.filter((x) => x.modelId === s.id && x.storageGb === c.storage_gb)) {
      manualUsed++;
      offers.push({
        id: String(o.id), condition: o.condition as FrozenOffer["condition"], seller: String(o.seller), platform: null,
        price: Number(o.price), mandatory_fees: o.mandatoryFees as number | null, shipping: o.shipping as number | null, available: true,
        checked_at: String(o.checkedAt), url: String(o.url), grade: (o.grade as string) ?? null, battery_note: (o.batteryNote as string) ?? null,
        warranty: (o.warranty as string) ?? null, returns_policy: (o.returnsPolicy as string) ?? null, stock: String(o.stock ?? "inconnu"),
        shipping_status: String(o.shippingStatus ?? "inconnue"), shipping_note: (o.shippingNote as string) ?? null, capacity_status: "confirmee",
        variant_check: "ok", currency: "EUR", price_conditions: null, source: "manuel",
      });
    }
    for (const cond of ["neuf", "reconditionne"] as const) {
      const series = history[c.id]?.[cond];
      if (!series || offers.some((o) => o.condition === cond)) continue;
      const checked = `${series.last}T06:00:00.000Z`;
      if ((today.getTime() - Date.parse(checked)) / 864e5 > OFFER_MAX_AGE_DAYS) continue;
      rebuilt++;
      offers.push({
        id: `reconstituee:${c.id}:${cond}`, condition: cond, seller: "Relevé reconstitué (historique des prix)", platform: null,
        price: series.points[series.points.length - 1][1], mandatory_fees: 0, shipping: 0, available: true, checked_at: checked,
        url: `https://pickjust.fr/telephone/${s.id}?go=${c.storage_gb}`, grade: null, battery_note: null, warranty: null, returns_policy: null,
        stock: "inconnu", shipping_status: "gratuite_annoncee", shipping_note: null, capacity_status: "confirmee", variant_check: "ok",
        currency: "EUR", price_conditions: null, reconstituee: true, source: "historique",
      });
    }
    return { id: c.id, storage_gb: c.storage_gb, ram_gb: c.ram_gb, offers };
  });
  const prices = (cond: string) => configs.flatMap((c) => c.offers.filter((o) => o.condition === cond).map((o) => o.price));
  const min = (l: number[]) => (l.length ? Math.min(...l) : null);
  models.push({
    id: s.id, name: s.name, brand_id: s.brand_id, brand_name: s.brand_name, os: s.os, form_factor: s.form_factor, release_date: s.release_date,
    image: null, specs: q.specMap(sp), measured: q.specMap(sp, "mesure"), support: q.displaySupportFor(s.id, pub),
    net5g: net.get(s.id) ?? null, reviews: q.pressReviewsFor(s.id), configs,
    storages: s.storages, minNew: min(prices("neuf")), minRefurb: min(prices("reconditionne")), priceNote: null, thumb: null,
  });
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({
  meta: {
    figeLe: date, version: JSON.parse(fs.readFileSync("package.json", "utf8")).version,
    origine: "Caractéristiques : base locale data/catalog.db. Offres : offers-manual.json (réelles) + dernier prix de price-history.json (reconstituées, frais supposés nuls).",
    historique: path.basename(historyFile), modeles: models.length, offresManuelles: manualUsed, offresReconstituees: rebuilt,
  },
  models,
}, null, 1));
console.log(`${out} : ${models.length} modèles, ${manualUsed} offres manuelles, ${rebuilt} offres reconstituées.`);
