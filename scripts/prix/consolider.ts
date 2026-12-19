/**
 * Lot 0 de l'étape 3 : rassemble les relevés de prix RÉELS déjà conservés localement dans le registre
 * data/sources/releves-prix.json, avec leur date et leur source d'origine. Aucun prix n'est inventé ni extrapolé.
 *
 * Sources lues (lecture seule) :
 *  a. la base indiquée (--db, ex. la copie isolée après « npm run refresh:offers ») : offres des collecteurs et
 *     relevés manuels, à leur date de relevé (checked_at) ;
 *  b. les derniers relevés valides des boutiques officielles (data/sources/releves-boutiques/*.json) ;
 *  c. les relevés manuels (data/sources/offers-manual.json) ;
 *  d. l'historique des prix (data/sources/price-history.json), seulement quand la source du point est établie sans
 *     ambiguïté par la chaîne de collecte (voir attribute()) ET qu'une adresse vérifiable de la même variante est connue.
 *     Sinon le point reste « historique seul » (compté, jamais affiché comme prix).
 *
 * Usage (simulation par défaut ; --valider écrit ; --annuler restaure la dernière sauvegarde) :
 *   npx tsx scripts/prix/consolider.ts --db=../etape3-isole/data/catalog.db --donnees=../etape3-isole/data/sources,data/sources [--valider]
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { PriceObservation } from "../../src/lib/dated-prices";
import { applyShippingPolicy, loadShippingPolicies } from "../shipping";
import { arg, checkObservation, flag, mergeObservations, readSources, readStore, rollback, writeJournal, writePending, writeStore } from "./lib";

if (flag("annuler")) {
  const r = rollback();
  console.log(r ? `Registre restauré depuis ${r}` : "Aucune sauvegarde à restaurer.");
  process.exit(0);
}

const now = new Date();
const importedAt = now.toISOString();
const dbPath = arg("db") ?? path.join(process.cwd(), "data", "catalog.db");
const roots = (arg("donnees") ?? "data/sources").split(",").map((r) => path.resolve(r));
const db = new DatabaseSync(dbPath, { readOnly: true });
const sources = readSources();
const knownConfigs = new Set((db.prepare("SELECT id FROM configs").all() as { id: string }[]).map((r) => r.id));
const knownModels = new Set((db.prepare("SELECT id FROM models").all() as { id: string }[]).map((r) => r.id));
const cfgModel = new Map((db.prepare("SELECT id, model_id, storage_gb FROM configs").all() as { id: string; model_id: string; storage_gb: number }[]).map((r) => [r.id, r]));

/** Source d'un relevé manuel, d'après le vendeur réel (une source nouvelle reste en attente). */
const manualSource = (seller: string) => /electro\s*d[ée]p[ôo]t/i.test(seller) ? "manuel-electro-depot" : /boulanger/i.test(seller) ? "manuel-boulanger" : `manuel-${seller.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const COLLECTORS = new Set(["apple-store-fr", "apple-refurb-fr", "samsung-fr", "google-store-fr"]);

const found: PriceObservation[] = [];
const historyOnly: { configId: string; condition: string; date: string; amount: number; why: string }[] = [];

// ── a. Base (offres des collecteurs et relevés manuels) ──
type OfferRow = { id: string; config_id: string; condition: string; seller: string; platform: string | null; price: number; mandatory_fees: number | null; shipping: number | null; url: string; checked_at: string; source: string; stock: string | null; variant_check: string | null; capacity_status: string | null; currency: string | null; price_conditions: string | null; variant_label: string | null; ram_gb: number | null; grade: string | null; is_demo: number | null };
for (const o of db.prepare("SELECT * FROM offers WHERE is_test=0").all() as OfferRow[]) {
  if (o.is_demo) continue;
  if (o.source === "releve-manuel") continue; // déjà issu du registre
  const sourceId = COLLECTORS.has(o.source) ? o.source : o.source === "manuel" ? manualSource(o.seller) : o.source;
  const c = cfgModel.get(o.config_id);
  if (!c) continue;
  found.push({
    id: `${o.id}@${o.checked_at}`, modelId: c.model_id, storageGb: c.storage_gb, ramGb: o.ram_gb, variantLabel: o.variant_label,
    condition: o.condition as PriceObservation["condition"], grade: o.grade, seller: o.seller, platform: o.platform, url: o.url, country: "FR",
    currency: o.currency ?? "EUR", price: o.price, shipping: o.shipping, mandatoryFees: o.mandatory_fees,
    stock: (o.stock === "en_stock" || o.stock === "rupture" ? o.stock : "inconnu"),
    offerType: o.price_conditions ? "conditionnel" : "comptant", conditions: o.price_conditions, validUntil: null,
    observedAt: new Date(o.checked_at).toISOString(), importedAt, method: o.source === "manuel" ? "manuel" : "collecteur", sourceId,
    proof: o.source === "manuel" ? `Relevé manuel de la fiche vendeur (offers-manual.json), constaté le ${o.checked_at.slice(0, 16)}` : `Relevé du collecteur ${o.source} (scripts/import.ts) du ${o.checked_at.slice(0, 16)}`,
    variantCheck: o.variant_check === "ecart" || o.capacity_status === "prix_de_depart" ? "incertaine" : "ok", lot: "lot-00",
  });
}

// ── b. Derniers relevés valides des boutiques officielles ──
const policies = loadShippingPolicies(path.resolve(roots[0], "..", ".."));
for (const root of roots) {
  const dir = path.join(root, "releves-boutiques");
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const snap = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as { source: string; releve_le: string; offres: (Record<string, unknown> & { id: string; modelId: string; storageGb: number; condition: string; seller: string; price: number; shipping: number | null; mandatoryFees: number | null; url: string; stock: string; platform?: string | null; priceConditions?: string | null; variantLabel?: string | null; ramGb?: number | null; capacityStatus?: string })[] };
    const at = `${snap.releve_le}T00:00:00.000Z`; // heure du relevé non conservée par le collecteur : jour seulement
    for (const raw of snap.offres) {
      const o = applyShippingPolicy(raw as never, policies[snap.source]) as typeof raw;
      found.push({
        id: `${o.id}@${at}`, modelId: o.modelId, storageGb: o.storageGb, ramGb: o.ramGb ?? null, variantLabel: o.variantLabel ?? null,
        condition: o.condition as PriceObservation["condition"], seller: o.seller, platform: o.platform ?? null, url: o.url, country: "FR", currency: "EUR",
        price: o.price, shipping: o.shipping ?? null, mandatoryFees: o.mandatoryFees ?? null,
        stock: o.stock === "en_stock" || o.stock === "rupture" ? o.stock : "inconnu", offerType: o.priceConditions ? "conditionnel" : "comptant",
        conditions: o.priceConditions ?? null, validUntil: null, observedAt: at, importedAt, method: "collecteur", sourceId: snap.source,
        proof: `Dernier relevé valide du collecteur ${snap.source} du ${snap.releve_le} (data/sources/releves-boutiques/${f}, heure non conservée)`,
        variantCheck: o.capacityStatus === "prix_de_depart" ? "incertaine" : "ok", lot: "lot-00",
      });
    }
  }
}

// ── c. Relevés manuels ──
for (const root of roots) {
  const f = path.join(root, "offers-manual.json");
  if (!fs.existsSync(f)) continue;
  for (const o of (JSON.parse(fs.readFileSync(f, "utf8")) as { offers: (Record<string, unknown> & { id: string; modelId: string; storageGb: number; condition: string; seller: string; price: number; shipping: number | null; mandatoryFees: number | null; url: string; stock: string; checkedAt: string; variantLabel?: string; color?: string })[] }).offers) {
    found.push({
      id: `${o.id}@${o.checkedAt}`, modelId: o.modelId, storageGb: o.storageGb, variantLabel: o.variantLabel ?? null, condition: o.condition as PriceObservation["condition"],
      seller: o.seller, platform: null, url: o.url, country: "FR", currency: "EUR", price: o.price, shipping: o.shipping, mandatoryFees: o.mandatoryFees,
      stock: o.stock === "en_stock" || o.stock === "rupture" ? o.stock : "inconnu", offerType: "comptant", conditions: null, validUntil: null,
      observedAt: o.checkedAt, importedAt, method: "manuel", sourceId: manualSource(o.seller),
      proof: `Relevé manuel de la fiche vendeur (offers-manual.json), constaté le ${o.checkedAt.slice(0, 16)}`, variantCheck: "ok", lot: "lot-00",
    });
  }
}

// ── d. Historique des prix, attribué seulement sans ambiguïté ──
/**
 * La chaîne de collecte quotidienne (GitHub Actions) n'a que deux origines possibles pour un point d'historique :
 * le collecteur officiel de la marque pour cet état, ou un relevé manuel. Un point dont le montant correspond à un
 * relevé manuel du même jour est ce relevé (déjà importé). Sinon, il vient du collecteur officiel de la marque
 * (Apple neuf / reconditionné, Samsung, Google) ; pour toute autre marque, la source est indéterminée.
 */
function attribute(configId: string, condition: string): string | null {
  if (configId.startsWith("apple-")) return condition === "neuf" ? "apple-store-fr" : condition === "reconditionne" ? "apple-refurb-fr" : null;
  if (configId.startsWith("samsung-")) return "samsung-fr";
  if (configId.startsWith("google-")) return "google-store-fr";
  return null;
}
const urlFor = (configId: string, condition: string, source: string) =>
  found.filter((o) => `${o.modelId}-${o.storageGb}` === configId && o.condition === condition && o.sourceId === source).sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0];
const policyFree = (source: string) => source === "samsung-fr" || source === "apple-store-fr" || source === "apple-refurb-fr";
const histRoot = roots.find((r) => fs.existsSync(path.join(r, "price-history.json")));
if (histRoot) {
  const hist = JSON.parse(fs.readFileSync(path.join(histRoot, "price-history.json"), "utf8")) as Record<string, Record<string, { points: [string, number][] }>>;
  for (const [cfg, conds] of Object.entries(hist)) {
    for (const [cond, h] of Object.entries(conds)) {
      for (const [date, amount] of h.points) {
        const same = found.filter((o) => `${o.modelId}-${o.storageGb}` === cfg && o.condition === cond && o.observedAt.slice(0, 10) === date);
        if (same.some((o) => Math.abs(o.price + (o.shipping ?? 0) + (o.mandatoryFees ?? 0) - amount) < 0.01)) continue; // déjà connu
        const src = attribute(cfg, cond);
        const ref = src ? urlFor(cfg, cond, src) : undefined;
        if (!src || !ref) { historyOnly.push({ configId: cfg, condition: cond, date, amount, why: !src ? "source du point indéterminée" : "aucune adresse vérifiable de la variante" }); continue; }
        const c = cfgModel.get(cfg);
        found.push({
          id: `historique:${src}:${cfg}:${cond}@${date}`, modelId: c?.model_id ?? ref.modelId, storageGb: c?.storage_gb ?? ref.storageGb, condition: cond as PriceObservation["condition"],
          seller: ref.seller, platform: ref.platform ?? null, url: ref.url, country: "FR", currency: "EUR", price: amount,
          shipping: policyFree(src) ? 0 : null, mandatoryFees: policyFree(src) ? 0 : null, stock: "inconnu", offerType: "comptant", conditions: null, validUntil: null,
          observedAt: `${date}T00:00:00.000Z`, importedAt, method: "historique", sourceId: src,
          proof: `Historique quotidien des prix (data/sources/price-history.json, point du ${date}), attribué à ${src} : seule source active pour cette variante dans la chaîne de collecte ; adresse de la même variante relevée par ce collecteur.`,
          variantCheck: "ok", lot: "lot-00",
        });
      }
    }
  }
}

// ── Contrôles, fusion, écriture ──
const store = readStore();
const accepted: PriceObservation[] = [], journal: { id: string; statut: string; raisons: string[] }[] = [], pending: { observation: PriceObservation; raisons: string[] }[] = [];
const seen = new Set<string>();
for (const o of found) {
  if (seen.has(o.id)) continue;
  seen.add(o.id);
  const c = checkObservation(o, { sources, knownModels, knownConfigs, now, peers: found });
  if (!c.ok) journal.push({ id: o.id, statut: "refusé", raisons: c.errors });
  else if (c.pending.length) { pending.push({ observation: o, raisons: c.pending }); journal.push({ id: o.id, statut: "en attente", raisons: c.pending }); }
  else accepted.push(o);
}
const { added, duplicates } = mergeObservations(store, accepted);
const models = new Set(added.map((o) => o.modelId));
console.log(`Relevés lus : ${seen.size} · conformes : ${accepted.length} (nouveaux : ${added.length}, déjà présents : ${duplicates}) · en attente : ${pending.length} · refusés : ${journal.filter((j) => j.statut === "refusé").length}`);
console.log(`Modèles distincts concernés par les nouveaux relevés : ${models.size} · points d'historique non attribuables : ${historyOnly.length}`);
const j = writeJournal("consolidation", journal);
fs.writeFileSync(path.join(path.dirname(j), "historique-seul.json"), JSON.stringify(historyOnly, null, 1) + "\n");
console.log(`Journal : ${path.relative(process.cwd(), j)}`);
if (flag("valider")) {
  store.observations.push(...added);
  const backup = writeStore(store);
  if (pending.length) writePending(pending);
  console.log(`ÉCRIT : ${added.length} relevé(s) ajoutés au registre${backup ? ` (sauvegarde : ${path.relative(process.cwd(), backup)})` : ""}.`);
} else console.log("Simulation seulement : rien n'est écrit. Relancer avec --valider après contrôle.");
