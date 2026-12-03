import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { importPstiSecurity, type PstiFile } from "../scripts/official";

const versioned = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "psti-security-eol.json"), "utf8")) as PstiFile;

describe("échéances PSTI (OPPO, OnePlus)", () => {
  it("fichier versionné : dates au jour, identifiants uniques et cohérents avec la marque", () => {
    const ids = new Set<string>();
    for (const [brand, b] of Object.entries(versioned.brands)) {
      expect(b.source_url).toMatch(/^https:\/\/(www\.)?(oppo|oneplus)\.com\/uk\/psti/);
      for (const m of b.models) {
        expect(m.eol).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(m.id.startsWith(`${brand}-`)).toBe(true);
        expect(ids.has(m.id)).toBe(false);
        ids.add(m.id);
        // Appliquée seulement si le code britannique a été retrouvé dans une source européenne.
        expect(m.uk_code).toMatch(/^CPH\d{4}$/);
        expect(m.eu_proof).toContain(m.uk_code);
      }
      for (const m of b.non_retenus ?? []) {
        expect(ids.has(m.id)).toBe(false);
        ids.add(m.id);
        expect(m.motif?.length).toBeGreaterThan(20);
      }
    }
    expect(ids.size).toBeGreaterThanOrEqual(40);
  });

  it("les entrées non retenues ne sont jamais appliquées", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "psti-"));
    fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
    const file: PstiFile = { checked_at: "2026-12-03", brands: { oneplus: { source_name: "OnePlus PSTI", source_url: "https://www.oneplus.com/uk/psti", models: [],
      non_retenus: [{ id: "oneplus-13", name: "OnePlus 13", eol: "2031-01-07", uk_code: "CPH2653", motif: "code européen non retrouvé" }] } } };
    fs.writeFileSync(path.join(root, "data", "sources", "psti-security-eol.json"), JSON.stringify(file));
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT);
      CREATE TABLE support (model_id TEXT PRIMARY KEY, upgrade_commitment TEXT, upgrade_count INTEGER, upgrade_end TEXT, security_years REAL,
        security_end TEXT, security_end_precision TEXT, source_name TEXT, source_url TEXT, policy_url TEXT, checked_at TEXT, level TEXT);
      INSERT INTO models VALUES ('oneplus-13','oneplus');`);
    const stats = { added: 0, updated: 0, notes: [] as string[] };
    importPstiSecurity(db, stats, root);
    expect(db.prepare("SELECT COUNT(*) AS n FROM support").get()).toEqual({ n: 0 });
    expect(stats.notes.join(" ")).toContain("oneplus-13");
  });

  it("officialise l'échéance, retire l'engagement communautaire, ne touche jamais une politique officielle", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "psti-"));
    fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
    const file: PstiFile = { checked_at: "2026-12-03", brands: { oneplus: { source_name: "OnePlus PSTI", source_url: "https://www.oneplus.com/uk/psti", models: [
      { id: "oneplus-15", name: "OnePlus 15", eol: "2031-11-13" }, { id: "oneplus-13", name: "OnePlus 13", eol: "2031-01-07" }, { id: "oneplus-99", name: "X", eol: "2032-01-01" }] } } };
    fs.writeFileSync(path.join(root, "data", "sources", "psti-security-eol.json"), JSON.stringify(file));
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE models (id TEXT, brand_id TEXT);
      CREATE TABLE support (model_id TEXT PRIMARY KEY, upgrade_commitment TEXT, upgrade_count INTEGER, upgrade_end TEXT, security_years REAL,
        security_end TEXT, security_end_precision TEXT, source_name TEXT, source_url TEXT, policy_url TEXT, checked_at TEXT, level TEXT);
      INSERT INTO models VALUES ('oneplus-15','oneplus'), ('oneplus-13','oneplus');
      INSERT INTO support (model_id, upgrade_commitment, security_end, level) VALUES ('oneplus-15','engagement variable','2031-12-31','communautaire');
      INSERT INTO support (model_id, upgrade_count, security_end, level) VALUES ('oneplus-13', 4, '2030-01-01', 'officiel');`);
    const stats = { added: 0, updated: 0, notes: [] as string[] };
    importPstiSecurity(db, stats, root);
    expect(db.prepare("SELECT security_end, level, upgrade_commitment FROM support WHERE model_id='oneplus-15'").get())
      .toEqual({ security_end: "2031-11-13", level: "officiel", upgrade_commitment: null });
    expect(db.prepare("SELECT security_end, upgrade_count FROM support WHERE model_id='oneplus-13'").get()).toEqual({ security_end: "2030-01-01", upgrade_count: 4 });
    expect(stats.notes.join(" ")).toContain("oneplus-99");
  });
});
