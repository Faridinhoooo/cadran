// Catalogue « smartphones 5G proposés en France » : rangement par gamme, recherche, règle de publication.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { compareByRange, placeModel } from "../src/lib/families";
import { searchModels } from "../src/lib/search";
import { auditCatalog, classifyFrance } from "../scripts/audit";
import { cellular5G } from "../scripts/proofs";

const m = (brand_id: string, name: string, release_date: string | null = null) => ({ id: `${brand_id}-${name}`, brand_id, name, release_date, brand_name: brand_id, series_name: null });
const order = (list: ReturnType<typeof m>[], brands = ["samsung", "apple", "google", "xiaomi", "redmi", "poco"]) => [...list].sort(compareByRange(brands)).map((x) => x.name);

describe("Rangement par marque puis par gamme", () => {
  it("Samsung : Z → S → A → XCover", () => {
    const fams = order([m("samsung", "Galaxy A55 5G"), m("samsung", "Galaxy XCover7"), m("samsung", "Galaxy S24"), m("samsung", "Galaxy Z Flip6"), m("samsung", "Galaxy Z Fold6")])
      .map((n) => placeModel({ brand_id: "samsung", name: n }).family!.label);
    expect(fams).toEqual(["Galaxy Z Fold", "Galaxy Z Flip", "Galaxy S", "Galaxy A", "Galaxy XCover"]);
  });
  it("Galaxy S24 : Ultra, +, base et FE dans la même génération, avant la S23", () => {
    expect(order([m("samsung", "Galaxy S23"), m("samsung", "Galaxy S24 FE"), m("samsung", "Galaxy S24"), m("samsung", "Galaxy S24+"), m("samsung", "Galaxy S24 Ultra")]))
      .toEqual(["Galaxy S24 Ultra", "Galaxy S24+", "Galaxy S24", "Galaxy S24 FE", "Galaxy S23"]);
    for (const n of ["Galaxy S24 Ultra", "Galaxy S24+", "Galaxy S24", "Galaxy S24 FE"]) expect(placeModel({ brand_id: "samsung", name: n }).genLabel).toBe("Galaxy S24");
  });
  it("une seule section POCO F (« F » et « POCO F » ne font pas deux gammes)", () => {
    const ids = new Set(["POCO F7", "POCO F8 Pro", "POCO F9 Ultra"].map((n) => placeModel({ brand_id: "poco", name: n }).family!.id));
    expect([...ids]).toEqual(["poco-f"]);
  });
  it("REDMI Note séparée des autres séries REDMI ; Pixel par génération", () => {
    expect(placeModel({ brand_id: "redmi", name: "REDMI Note 13 Pro 5G" }).family!.id).toBe("redmi-note");
    expect(placeModel({ brand_id: "redmi", name: "REDMI 13C" }).family!.id).toBe("redmi-c");
    expect(placeModel({ brand_id: "google", name: "Pixel 9 Pro Fold" }).genLabel).toBe("Pixel 9");
    expect(placeModel({ brand_id: "google", name: "Pixel 9a" }).genLabel).toBe("Pixel 9");
  });
  it("aucune variante n'est créée : seules les fiches présentes sont rangées", () => {
    expect(order([m("samsung", "Galaxy S25 Edge"), m("samsung", "Galaxy S25")])).toEqual(["Galaxy S25 Edge", "Galaxy S25"]);
  });
});

describe("Recherche : écritures usuelles", () => {
  const items = [m("samsung", "Galaxy S22+"), m("samsung", "Galaxy S22"), m("redmi", "REDMI Note 14 Pro+ 5G"), m("redmi", "REDMI Note 14 Pro 5G")];
  const brands = [{ id: "samsung", name: "Samsung", parent_id: null, aliases: [] }, { id: "redmi", name: "REDMI", parent_id: null, aliases: [] }];
  it("« S22 Plus » et « S22+ » trouvent la même fiche, sous son nom officiel", () => {
    expect(searchModels(items, "Galaxy S22 Plus", brands).map((x) => x.name)).toEqual(["Galaxy S22+"]);
    expect(searchModels(items, "Galaxy S22+", brands).map((x) => x.name)).toEqual(["Galaxy S22+"]);
  });
  it("« Redmi Note 14+ » suggère le Pro+ correspondant sans créer de modèle", () => {
    expect(searchModels(items, "Redmi Note 14+", brands).map((x) => x.name)).toEqual(["REDMI Note 14 Pro+ 5G"]);
  });
});

describe("Preuves 5G et France", () => {
  it("la 5G se lit dans la rubrique réseau, jamais dans le Wi-Fi 5 GHz", () => {
    expect(cellular5G("Réseau | 5G Sub6G : n1/n3/n78 | Wi-Fi 6")).toBe(true);
    expect(cellular5G("Wi-Fi 5 GHz | 4G : LTE")).toBeNull();
  });
  it("types de preuve française reconnus ; une page technique seule ne suffit pas", () => {
    expect(classifyFrance("Vendu par Xiaomi en France, relevé du 2026-11-30 (https://www.mi.com/fr/x)")?.kind).toBe("boutique officielle");
    expect(classifyFrance("Prélèvement ANFR : https://www.anfr.fr/das/X")?.kind).toMatch(/ANFR/);
    expect(classifyFrance("Page officielle ASUS France : https://www.asus.com/fr/x")).toBeNull();
    expect(classifyFrance("Offre marchand référencée (Amazon) : https://www.frandroid.com/x")).toBeNull();
  });
});

describe("Règle de publication (base en mémoire)", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE models (id TEXT PRIMARY KEY, name TEXT, fr_status TEXT, fr_source TEXT, is_test INTEGER DEFAULT 0);
    CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT);
    CREATE TABLE configs (id TEXT, model_id TEXT); CREATE TABLE offers (config_id TEXT, source TEXT, url TEXT, first_seen_at TEXT, checked_at TEXT, is_test INTEGER DEFAULT 0, is_demo INTEGER DEFAULT 0);
    CREATE TABLE product_ids (scheme TEXT, value TEXT, model_id TEXT);`);
  const add = (id: string, fr: string | null, g5: [string, string] | null) => {
    db.prepare("INSERT INTO models (id, name, fr_status, fr_source) VALUES (?,?,?,?)").run(id, id, fr ? "confirme" : "a_verifier", fr);
    if (g5) db.prepare("INSERT INTO specs VALUES (?,?,?,?,?,?,?,?)").run(id, "five_g", g5[0], "annonce", "Fiche", "https://exemple.test/fiche", "2026-11-30", g5[1]);
  };
  add("cinq-g-france", "Vendu par X en France, relevé du 2026-11-30 (https://boutique.test/a)", ["true", "officiel"]);
  add("quatre-g", "Vendu par X en France, relevé du 2026-11-30 (https://boutique.test/b)", ["false", "officiel"]);
  add("reseau-inconnu", "Vendu par X en France, relevé du 2026-11-30 (https://boutique.test/c)", null);
  add("5g-saisie-a-la-main", "Vendu par X en France, relevé du 2026-11-30 (https://boutique.test/d)", ["true", "editorial"]);
  add("5g-sans-france", null, ["true", "officiel"]);
  auditCatalog(db, { updated: 0, notes: [] }, {});
  const dec = (id: string) => (db.prepare("SELECT decision, public FROM catalog_audit WHERE model_id=?").get(id) as { decision: string; public: number });
  it("publiée seulement avec une preuve 5G ET une preuve France", () => {
    expect(dec("cinq-g-france")).toEqual({ decision: "publiée", public: 1 });
    expect(dec("5g-sans-france").public).toBe(0);
  });
  it("4G uniquement : hors catalogue public ; réseau inconnu ou saisi à la main : à vérifier", () => {
    expect(dec("quatre-g")).toEqual({ decision: "4G uniquement", public: 0 });
    expect(dec("reseau-inconnu")).toEqual({ decision: "preuve manquante", public: 0 });
    expect(dec("5g-saisie-a-la-main").public).toBe(0);
  });
  it("deux audits successifs ne créent aucun doublon", () => {
    auditCatalog(db, { updated: 0, notes: [] }, {});
    expect((db.prepare("SELECT COUNT(*) n FROM catalog_audit").get() as { n: number }).n).toBe(5);
  });
});

describe.skipIf(!existsSync("data/catalog.db"))("Cas réels de la base", () => {
  // Ouverte au premier test : le corps d'un describe ignoré s'exécute quand même (sans base en CI).
  let _db: DatabaseSync | null = null;
  const db = () => (_db ??= new DatabaseSync("data/catalog.db", { readOnly: true }));
  const dec = (id: string) => (db().prepare("SELECT decision FROM catalog_audit WHERE model_id=?").get(id) as { decision: string } | undefined)?.decision;
  it("REDMI Note 13 Pro 5G publié, sa variante 4G hors catalogue", () => {
    expect(dec("redmi-note-13-pro-5g")).toBe("publiée");
    expect(dec("redmi-note-13-pro")).toBe("4G uniquement");
  });
  it("iPhone 13 : 5G établie malgré son nom ; Galaxy S22+ et A14 5G publiés", () => {
    expect(dec("apple-iphone-13")).toBe("publiée");
    expect(dec("samsung-galaxy-s22-plus")).toBe("publiée");
    expect(dec("samsung-galaxy-a14-5g")).toBe("publiée");
  });
});
