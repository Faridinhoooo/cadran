// Étape 3 bis — reprise sûre : le relevé le plus frais d'une même fiche fait foi, l'historique reste intact,
// deux grades restent deux offres, rechargement idempotent. Données FICTIVES (example.test), base en mémoire.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { loadObservationsIntoDb } from "../scripts/prix/charger";
import type { PriceObservation } from "../src/lib/dated-prices";

const T = new Date("2026-12-19T14:00:00Z");
function obs(p: Partial<PriceObservation> & { at: string; price: number }): PriceObservation {
  const { at, ...rest } = p;
  const base: PriceObservation = {
    id: "", modelId: "fictif-a", storageGb: 128, condition: "neuf", seller: "Boutique test", platform: null, url: "https://example.test/ref/1",
    country: "FR", currency: "EUR", price: 0, shipping: null, mandatoryFees: 0, stock: "en_stock", offerType: "comptant", conditions: null, validUntil: null,
    observedAt: at, importedAt: at, method: "manuel", sourceId: "src-ok", proof: "test", variantCheck: "ok",
  };
  const o = { ...base, ...rest };
  return { ...o, id: `csv:src-ok:${o.modelId}-${o.storageGb}:${o.condition}:${o.grade ?? ""}:boutique@${at}` };
}
function setup(list: PriceObservation[]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pj-reprise-"));
  fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
  fs.writeFileSync(path.join(root, "data", "sources", "releves-prix.json"), JSON.stringify({ observations: list }));
  fs.writeFileSync(path.join(root, "data", "sources", "sources-prix.json"), JSON.stringify({ sources: [{ id: "src-ok", reuse: "approuvee" }] }));
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE models (id TEXT PRIMARY KEY); INSERT INTO models VALUES ('fictif-a');
    CREATE TABLE configs (id TEXT PRIMARY KEY, model_id TEXT, storage_gb INTEGER);
    CREATE TABLE offers (id TEXT PRIMARY KEY, config_id TEXT, condition TEXT, seller TEXT, platform TEXT, price REAL, mandatory_fees REAL, shipping REAL,
      grade TEXT, url TEXT, available INTEGER, checked_at TEXT, source TEXT, is_test INTEGER, market TEXT, stock TEXT, capacity_status TEXT,
      first_seen_at TEXT, is_demo INTEGER, currency TEXT, price_conditions TEXT, variant_label TEXT, ram_gb INTEGER, variant_check TEXT);`);
  return { root, db };
}
const live = (db: DatabaseSync) => db.prepare("SELECT price, shipping, grade FROM offers WHERE available=1 ORDER BY price").all().map((r) => ({ ...r }));

describe("reprise : le relevé le plus frais fait foi", () => {
  it("frais lus plus tard : l'offre à livraison inconnue est retirée, les deux relevés restent dans l'historique", () => {
    const { root, db } = setup([obs({ at: "2026-12-19T09:38:00Z", price: 699 }), obs({ at: "2026-12-19T13:43:00Z", price: 699, shipping: 0 })]);
    const r = loadObservationsIntoDb(db, root, T);
    expect(r.superseded).toBe(1);
    expect(live(db)).toEqual([{ price: 699, shipping: 0, grade: null }]);
    expect((db.prepare("SELECT count(*) n FROM price_observations").get() as { n: number }).n).toBe(2);
  });
  it("rupture constatée plus tard : plus aucune offre disponible", () => {
    const { root, db } = setup([obs({ at: "2026-12-19T09:39:00Z", price: 649.99 }), obs({ at: "2026-12-19T13:43:00Z", price: 649.99, stock: "rupture" })]);
    loadObservationsIntoDb(db, root, T);
    expect(live(db)).toEqual([]);
  });
  it("un relevé plus ANCIEN chargé après coup ne remplace jamais le plus frais", () => {
    const { root, db } = setup([obs({ at: "2026-12-19T13:00:00Z", price: 500, shipping: 0 }), obs({ at: "2026-12-18T09:00:00Z", price: 450, shipping: 0 })]);
    loadObservationsIntoDb(db, root, T);
    expect(live(db)).toEqual([{ price: 500, shipping: 0, grade: null }]);
  });
  it("deux grades de reconditionné chez le même vendeur restent deux offres", () => {
    const { root, db } = setup([
      obs({ at: "2026-12-19T09:28:00Z", price: 279.98, shipping: 0, condition: "reconditionne", grade: "B" }),
      obs({ at: "2026-12-19T09:29:00Z", price: 329.98, shipping: 0, condition: "reconditionne", grade: "A" }),
    ]);
    loadObservationsIntoDb(db, root, T);
    expect(live(db).map((x) => x.grade)).toEqual(["B", "A"]);
  });
  it("rechargement idempotent : rien de plus à retirer au second passage", () => {
    const { root, db } = setup([obs({ at: "2026-12-19T09:38:00Z", price: 699 }), obs({ at: "2026-12-19T13:43:00Z", price: 699, shipping: 0 })]);
    loadObservationsIntoDb(db, root, T);
    const second = loadObservationsIntoDb(db, root, T);
    expect(second.superseded).toBe(0);
    expect(second.offers).toBe(0); // compteur exact : aucune offre recréée au second passage
    expect(live(db)).toHaveLength(1);
  });
});

import { campaignPlan, progressDate } from "../scripts/prix/campagne";

describe("plan de campagne (simulation, rien n'est programmé)", () => {
  const T0 = new Date("2026-12-19T14:00:00Z");
  const v = (status: string, observedAt: string | null, renew = "aucun") => ({ storage: 128, condition: "neuf", status, observedAt, renew });
  const models = [
    { id: "vieillit", status: "date", variants: [v("date", "2026-12-02T09:00:00Z", "prioritaire")] },
    { id: "frais", status: "actuel_frais", variants: [v("actuel_frais", "2026-12-19T09:00:00Z")] },
    { id: "rupture", status: "historique", variants: [v("historique", "2026-12-19T13:00:00Z")] },
    { id: "jamais", status: "inconnu", variants: [] },
    { id: "absent-recent", status: "inconnu", variants: [] },
    { id: "absent-ancien", status: "inconnu", variants: [] },
    { id: "panne", status: "inconnu", variants: [] },
    { id: "ok", status: "actuel", variants: [v("actuel", "2026-12-19T09:00:00Z")] },
  ];
  const done = { "absent-recent": "19-12-2026 · lot 02 · absent", "absent-ancien": "01-12-2026 · lot 00 · absent", panne: "19-12-2026 · échec temporaire : page indisponible" };

  it("ordre : échéances, frais, à revérifier, échecs temporaires, sans source, réexamens ; l'offre actuelle n'est pas reprise", () => {
    const p = campaignPlan(models, done, T0);
    expect(p.items.map((i) => `${i.id}:${i.motif}`)).toEqual(["vieillit:echeance", "frais:frais_a_confirmer", "rupture:a_reverifier", "panne:echec_temporaire", "jamais:sans_source", "absent-ancien:reexamen"]);
    expect(p.skipped.map((s) => s.id)).toEqual(["absent-recent"]);
    expect(p.items[0].detail).toContain("sort le 2027-01-01");
  });
  it("réexamen sans suppression manuelle : passé le délai, ou tout de suite avec --reexaminer", () => {
    expect(campaignPlan(models, done, new Date("2027-01-02T14:00:00Z")).skipped).toHaveLength(0);
    expect(campaignPlan(models, done, T0, { force: true }).items.some((i) => i.id === "absent-recent" && i.motif === "reexamen")).toBe(true);
    expect(Object.keys(done)).toHaveLength(3); // la progression n'est jamais modifiée par le plan
  });
  it("date de progression lue en tête d'entrée ; sans date, toujours à réexaminer", () => {
    expect(progressDate("19-12-2026 · lot 02")?.toISOString()).toBe("2026-12-19T00:00:00.000Z");
    expect(progressDate("absent")).toBeNull();
    expect(campaignPlan([{ id: "x", status: "inconnu", variants: [] }], { x: "absent" }, T0).items[0].motif).toBe("reexamen");
  });
});

import { doneFor, legacyAttempts } from "../scripts/prix/campagne";
describe("tentatives par source : une nouvelle enseigne n'est jamais bloquée", () => {
  const T1 = new Date("2026-12-19T15:00:00Z");
  const models = [{ id: "absent-partout", status: "inconnu", variants: [] }];
  const legacy = legacyAttempts({ "absent-partout": "19-12-2026 · lots 01-02 · absent" });
  it("chez Boulanger (déjà cherché) : non repris ; chez une nouvelle source : à traiter", () => {
    expect(campaignPlan(models, doneFor("manuel-boulanger", legacy), T1).skipped).toHaveLength(1);
    expect(campaignPlan(models, doneFor("nouvelle-enseigne", legacy), T1).items[0].motif).toBe("sans_source");
  });
  it("la tentative la plus récente d'une source fait foi ; l'historique reste entier", () => {
    const att = [...legacy, { campagne: "3C", source: "nouvelle-enseigne", modelId: "absent-partout", resultat: "echec_temporaire" as const, date: "2026-12-19T14:30:00Z" }];
    expect(campaignPlan(models, doneFor("nouvelle-enseigne", att), T1).items[0].motif).toBe("echec_temporaire");
    expect(att).toHaveLength(3);
  });
});
