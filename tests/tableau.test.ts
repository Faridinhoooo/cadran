import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { importReleves, importTableau, variantNames, parseCameras, parseRow, readTableau, TABLEAU_SOURCE } from "../scripts/tableau";

const row = (l: string) => parseRow(l.split("|"));

describe("tableau 2023–2026", () => {
  it("lit une ligne complète", () => {
    const v = row(`google|Pixel 9a|04/2025|6,3" OLED 120 Hz|Tensor G4|8 / 128-256 Go|48 + 13 UW|5 100 mAh / 23 W|186 g`);
    expect(v).toEqual({ screen_in: 6.3, refresh_hz: 120, screen_tech: "OLED", chip: "Tensor G4", ram_gb: 8, cameras: "48 Mpx principal, 13 Mpx ultra grand-angle", optical_zoom: 1, battery_mah: 5100, charge_w: 23, weight_g: 186 });
  });
  it("ignore les valeurs approximatives, non communiquées ou imprécises", () => {
    const v = row(`apple|iPhone 17 Pro Max|09/2025|6,9" OLED 120 Hz|A19 Pro|n.c. / 256 Go-2 To|48 + 48 UW + 48 (4x)|≈4 800-5 100 mAh / 40 W|231 g`);
    expect(v.battery_mah).toBeUndefined();
    expect(v.charge_w).toBeUndefined();
    expect(v.ram_gb).toBeUndefined();
    expect(v.optical_zoom).toBe(4);
    const s = row(`samsung|Galaxy A15 / A15 5G|12/2023|6,5" AMOLED 90 Hz|Helio G99 / Dimensity 6100+|4 / 128 Go|50 + 5 UW + 2|5 000 mAh / 25 W|200 g`);
    expect(s.chip).toBeUndefined();
    expect(parseCameras("200 + UW + télé")).toBeNull();
    expect(row(`apple|iPhone 16|09/2024|6,1" OLED 60 Hz|A18|8 Go / 128-512 Go|48 + 12 UW|3 561 mAh / MagSafe 25 W|170 g`).charge_w).toBeUndefined();
  });
  it("décrit téléobjectif et macro", () => {
    expect(parseCameras("200 + 12 UW + 10 (3x) + 50 (5x)")).toEqual({ text: "200 Mpx principal, 12 Mpx ultra grand-angle, 10 Mpx téléobjectif 3x, 50 Mpx téléobjectif 5x", zoom: 5 });
    expect(parseCameras(`50 (1") + 50 (3,2x) + 50 UW`)?.zoom).toBe(3.2);
  });
  it("une ligne à deux variantes vaut pour chacune", () => {
    expect(variantNames("Redmi 15C / 15C 5G")).toEqual(["Redmi 15C", "Redmi 15C 5G"]);
    expect(variantNames("Galaxy A15 / A15 5G")).toEqual(["Galaxy A15", "Galaxy A15 5G"]);
    expect(variantNames("Pixel 9a")).toEqual(["Pixel 9a"]);
  });
  it("toutes les lignes du fichier se lisent", () => {
    const rows = readTableau();
    expect(rows.length).toBe(231);
    expect(rows.every((r) => r.cols.length === 10)).toBe(true);
  });
  it("complète seulement les champs vides et signale les écarts", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT, name TEXT, is_test INTEGER DEFAULT 0);
      CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT, PRIMARY KEY (model_id, key, kind));
      INSERT INTO models (id, brand_id, name) VALUES ('google-pixel-9a','google','Pixel 9a'), ('realme-14-5g','realme','realme 14 5G');
      INSERT INTO specs VALUES ('google-pixel-9a','battery_mah','4800','annonce','Google Store',NULL,NULL,'officiel');`);
    const r = importTableau(db);
    expect(r.conflicts).toEqual([expect.objectContaining({ id: "google-pixel-9a", key: "battery_mah", ours: 4800, tableau: 5100 })]);
    expect(db.prepare("SELECT value FROM specs WHERE model_id='google-pixel-9a' AND key='battery_mah'").get()).toEqual({ value: "4800" });
    expect(db.prepare("SELECT source_name FROM specs WHERE model_id='google-pixel-9a' AND key='weight_g'").get()).toEqual({ source_name: TABLEAU_SOURCE });
    expect(db.prepare("SELECT value FROM specs WHERE model_id='realme-14-5g' AND key='battery_mah'").get()).toEqual({ value: "6000" });
    const again = importTableau(db);
    expect(again.filled).toEqual([]);
  });
  it("relevés officiels : champs vides seulement, niveau officiel avec l'URL", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT, name TEXT, is_test INTEGER DEFAULT 0);
      CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT, PRIMARY KEY (model_id, key, kind));
      INSERT INTO models (id, brand_id, name) VALUES ('google-pixel-7','google','Pixel 7');
      INSERT INTO specs VALUES ('google-pixel-7','weight_g','199','annonce','Autre',NULL,NULL,'officiel');`);
    const r = importReleves(db);
    expect(r.unknown.length).toBeGreaterThan(0);
    expect(db.prepare("SELECT value FROM specs WHERE model_id='google-pixel-7' AND key='weight_g'").get()).toEqual({ value: "199" });
    expect(db.prepare("SELECT value, level, source_url FROM specs WHERE model_id='google-pixel-7' AND key='battery_mah'").get()).toEqual({ value: "4355", level: "officiel", source_url: "https://support.google.com/pixelphone/answer/7158570?hl=fr" });
    expect(importReleves(db).filled).toBe(0);
  });
  it("relevés officiels : remplacent une saisie éditoriale désignée, jamais une valeur officielle", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT, name TEXT, is_test INTEGER DEFAULT 0);
      CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT, PRIMARY KEY (model_id, key, kind));
      INSERT INTO models (id, brand_id, name) VALUES ('samsung-galaxy-a26-5g','samsung','Galaxy A26 5G'), ('samsung-galaxy-a57-5g','samsung','Galaxy A57 5G');
      INSERT INTO specs VALUES ('samsung-galaxy-a26-5g','chip','"Exynos 1280"','annonce','Saisie',NULL,NULL,'editorial');
      INSERT INTO specs VALUES ('samsung-galaxy-a57-5g','chip','"Autre"','annonce','Samsung',NULL,NULL,'officiel');`);
    expect(importReleves(db).replaced).toBe(1);
    expect(db.prepare("SELECT value, level FROM specs WHERE model_id='samsung-galaxy-a26-5g' AND key='chip'").get()).toEqual({ value: '"Exynos 1380"', level: "officiel" });
    expect(db.prepare("SELECT value FROM specs WHERE model_id='samsung-galaxy-a57-5g' AND key='chip'").get()).toEqual({ value: '"Autre"' });
  });
  it("relevés officiels : corrigent une valeur Open Icecat désignée, qu'un nouvel import Icecat ne peut plus réécrire", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT, name TEXT, is_test INTEGER DEFAULT 0);
      CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT, PRIMARY KEY (model_id, key, kind));
      INSERT INTO models (id, brand_id, name) VALUES ('samsung-galaxy-z-flip8','samsung','Galaxy Z Flip8');
      INSERT INTO specs VALUES ('samsung-galaxy-z-flip8','expandable','true','annonce','Open Icecat',NULL,NULL,'autorise');`);
    expect(importReleves(db).replaced).toBe(1);
    expect(db.prepare("SELECT value, level FROM specs WHERE model_id='samsung-galaxy-z-flip8' AND key='expandable'").get()).toEqual({ value: "false", level: "officiel" });
    // Même garde que l'upsert Icecat : seules les lignes editorial/autorise sont réécrites.
    db.prepare("UPDATE specs SET value='true' WHERE model_id='samsung-galaxy-z-flip8' AND key='expandable' AND level IN ('editorial','autorise')").run();
    expect(db.prepare("SELECT value FROM specs WHERE model_id='samsung-galaxy-z-flip8' AND key='expandable'").get()).toEqual({ value: "false" });
  });
  it("relevés officiels : capacités ajoutées seulement si absentes", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT, name TEXT, is_test INTEGER DEFAULT 0);
      CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT, PRIMARY KEY (model_id, key, kind));
      CREATE TABLE configs (id TEXT PRIMARY KEY, model_id TEXT, storage_gb INTEGER, ram_gb INTEGER);
      INSERT INTO models (id, brand_id, name) VALUES ('samsung-galaxy-z-flip7-fe','samsung','Galaxy Z Flip7 FE');`);
    expect(importReleves(db).configs).toBe(1);
    expect(db.prepare("SELECT storage_gb, ram_gb FROM configs WHERE model_id='samsung-galaxy-z-flip7-fe'").all().map((r) => ({ ...r }))).toEqual([{ storage_gb: 128, ram_gb: 8 }]);
    expect(importReleves(db).configs).toBe(0);
  });
});
