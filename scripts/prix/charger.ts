/**
 * Charge le registre des relevés (data/sources/releves-prix.json) dans la base, sources approuvées seulement.
 * Appelé par scripts/import.ts (étape « offers ») ; utilisable seul : npx tsx scripts/prix/charger.ts
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { freshness, rejectReason, type PriceObservation, type PriceSource } from "../../src/lib/dated-prices";

/**
 * Offre du jour : mêmes refus que pour un prix daté, sauf la livraison inconnue. Une offre récente dont la livraison
 * n'est pas publiée entre en base avec livraison NULL : le site l'affiche « frais à vérifier » (jamais 0 € supposé) et
 * le moteur ne la compte pas comme coût total confirmé. Un prix DATÉ exige toujours un total complet.
 */
export const freshOfferOk = (reason: string | null) => reason === null || reason.startsWith("total incomplet");

export function loadObservationsIntoDb(db: DatabaseSync, root: string, today = new Date()): { observations: number; offers: number; skipped: number; superseded: number } {
  const storeFile = path.join(root, "data", "sources", "releves-prix.json");
  const srcFile = path.join(root, "data", "sources", "sources-prix.json");
  db.exec(`CREATE TABLE IF NOT EXISTS price_observations (id TEXT PRIMARY KEY, config_id TEXT NOT NULL, model_id TEXT NOT NULL,
    observed_at TEXT NOT NULL, source_id TEXT NOT NULL, data TEXT NOT NULL)`);
  if (!fs.existsSync(storeFile) || !fs.existsSync(srcFile)) return { observations: 0, offers: 0, skipped: 0, superseded: 0 };
  const approved = new Set((JSON.parse(fs.readFileSync(srcFile, "utf8")) as { sources: PriceSource[] }).sources.filter((s) => s.reuse === "approuvee").map((s) => s.id));
  const list = (JSON.parse(fs.readFileSync(storeFile, "utf8")) as { observations: PriceObservation[] }).observations;
  const hasModel = db.prepare("SELECT 1 FROM models WHERE id=?");
  const ins = db.prepare("INSERT INTO price_observations (id, config_id, model_id, observed_at, source_id, data) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING");
  const cfg = db.prepare("INSERT INTO configs (id, model_id, storage_gb) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING");
  const hasOffer = db.prepare("SELECT 1 FROM offers WHERE id=?");
  const offer = db.prepare(`INSERT INTO offers (id, config_id, condition, seller, platform, price, mandatory_fees, shipping, grade, url, available,
    checked_at, source, is_test, market, stock, capacity_status, first_seen_at, is_demo, currency, price_conditions, variant_label, ram_gb, variant_check)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'releve-manuel', 0, 'FR', ?, 'confirmee', ?, 0, ?, ?, ?, ?, 'ok') ON CONFLICT(id) DO NOTHING`);
  // Le relevé le plus récent d'une même fiche (vendeur, variante, état, grade, URL) fait foi (étape 3 bis) :
  // une rupture ou un nouveau prix plus frais retire l'offre tirée d'un relevé plus ancien (l'historique reste intact).
  const latestKey = new Map<string, string>();
  // Grade et URL dans la clé : deux reconditionnés de grades différents chez le même vendeur restent deux offres.
  const keyOf = (o: PriceObservation) => [`${o.modelId}-${o.storageGb}`, o.condition, o.seller, o.grade ?? "", o.url].join("\u0001");
  for (const o of list) if (approved.has(o.sourceId)) { const k = keyOf(o), cur = latestKey.get(k); if (!cur || o.observedAt > cur) latestKey.set(k, o.observedAt); }
  const retire = db.prepare("UPDATE offers SET available=0 WHERE id LIKE 'releve:%' AND config_id=? AND condition=? AND seller=? AND IFNULL(grade,'')=? AND url=? AND checked_at < ? AND available=1");
  let observations = 0, offers = 0, skipped = 0, superseded = 0;
  for (const o of list) {
    if (!approved.has(o.sourceId) || !hasModel.get(o.modelId)) { skipped++; continue; }
    const configId = `${o.modelId}-${o.storageGb}`;
    cfg.run(configId, o.modelId, o.storageGb);
    ins.run(o.id, configId, o.modelId, o.observedAt, o.sourceId, JSON.stringify(o));
    observations++;
    // Relevé manuel ou importé encore récent : offre comme les autres (les collecteurs ont déjà la leur).
    if ((o.method === "manuel" || o.method === "api" || o.method === "flux") && freshness(o.observedAt, today) === "actuel"
      && freshOfferOk(rejectReason(o, today, approved)) && !hasOffer.get(o.id.split("@")[0])) {
      // Compte seulement les offres réellement insérées (ON CONFLICT DO NOTHING : un rechargement n'en crée aucune).
      offers += Number(offer.run(`releve:${o.id}`, configId, o.condition, o.seller, o.platform ?? null, o.price, o.mandatoryFees, o.shipping, o.grade ?? null, o.url,
        o.stock === "rupture" ? 0 : 1, o.observedAt, o.stock, o.observedAt, o.currency, o.conditions ?? null, o.variantLabel ?? null, o.ramGb ?? null).changes);
    }
  }
  for (const [k, at] of latestKey) {
    const [configId, condition, seller, grade, url] = k.split("\u0001");
    superseded += Number(retire.run(configId, condition, seller, grade, url, at).changes);
  }
  return { observations, offers, skipped, superseded };
}

if (process.argv[1]?.endsWith("charger.ts")) {
  void import("../../src/lib/db").then(({ openDb }) => {
    const r = loadObservationsIntoDb(openDb(), process.cwd());
    console.log(`Relevés chargés : ${r.observations} ; offres récentes créées : ${r.offers} ; ignorés : ${r.skipped} ; offres retirées par un relevé plus récent : ${r.superseded}`);
  });
}
