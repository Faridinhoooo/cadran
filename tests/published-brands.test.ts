import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA } from "../src/lib/schema";
import { publishedBrands, unexplainedBrandLosses } from "../src/lib/published-brands";
import type { CatalogPolicy } from "../src/lib/catalog-policy";

const policy = { publishOnlyPriced: false, acceptStartingPrices: false, maxOfferAgeDays: 3, publicationFilter: "aucun", publicationRule: "france_support24" } as CatalogPolicy;
const now = new Date("2026-12-10T08:00:00Z");

function db() {
  const d = new DatabaseSync(":memory:");
  d.exec(SCHEMA);
  d.exec(`INSERT INTO brands (id, name) VALUES ('xiaomi','Xiaomi'), ('vivo','vivo'), ('asus','ASUS');
    INSERT INTO brands (id, name, parent_id) VALUES ('redmi','REDMI','xiaomi');`);
  const m = d.prepare("INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at) VALUES (?,?,?,'fr','confirme','2026-12-10','2026-12-10')");
  const e = d.prepare(`INSERT INTO catalog_eligibility (model_id, decision, support_status, reason, decision_4g, reason_4g, publish_until_4g, computed_on)
    VALUES (?, 'non', 'x', 'x', ?, 'x', ?, '2026-12-10')`);
  m.run("redmi-a", "redmi", "REDMI A"); e.run("redmi-a", "éligible", "2028-01-01");
  m.run("vivo-a", "vivo", "vivo A"); e.run("vivo-a", "non éligible", null); // preuve absente ce jour-là
  m.run("asus-a", "asus", "ASUS A"); e.run("asus-a", "non éligible", "2026-12-01"); // période terminée
  return d;
}

describe("Marques publiées", () => {
  it("REDMI compte avec Xiaomi", () => {
    expect(publishedBrands(db(), policy, now)).toEqual(["xiaomi"]);
  });
  it("une marque disparue sans fin de publication bloque le déploiement ; une fin réelle est acceptée", () => {
    expect(unexplainedBrandLosses(db(), ["xiaomi", "vivo", "asus"], policy, now)).toEqual(["vivo"]);
  });
});
