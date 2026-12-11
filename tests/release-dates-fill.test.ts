// Une date de sortie vide se complète même si la fiche porte déjà le niveau « officiel » ; une date renseignée n'est jamais remplacée.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db";
import { importOfficialReleaseDates } from "../scripts/official";

function setup(date: string | null) {
  const db = openDb(":memory:");
  db.exec(`INSERT INTO brands (id, name) VALUES ('t','Test');
    INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at) VALUES ('t-1','t','Test 1','monde','a_verifier','x','x');`);
  db.prepare("UPDATE models SET release_date=?, release_level='officiel', release_source='Année publiée' WHERE id='t-1'").run(date);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rd-"));
  fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
  fs.writeFileSync(path.join(root, "data", "sources", "release-dates.json"), JSON.stringify({ models: { "t-1": { date: "2025-10-30", scope: "ue", level: "officiel", quote: "q", url: "https://example.test/" } } }));
  importOfficialReleaseDates(db, { added: 0, updated: 0, notes: [] }, root);
  return db.prepare("SELECT release_date, release_scope FROM models WHERE id='t-1'").get();
}

describe("Dates de sortie officielles", () => {
  it("complète une date vide sur une fiche déjà « officielle »", () => {
    expect(setup(null)).toEqual({ release_date: "2025-10-30", release_scope: "ue" });
  });
  it("ne remplace pas une date officielle déjà renseignée", () => {
    expect(setup("2025-11-03")).toEqual({ release_date: "2025-11-03", release_scope: "monde" });
  });
});
