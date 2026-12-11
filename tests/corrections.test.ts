// Corrections vérifiées : comparaison stricte, jamais d'écrasement à l'aveugle.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db";
import { applyCorrections, readCorrections, type VerifiedCorrection } from "../scripts/corrections";

const base = { citation: "c", source_url: "https://example.test/", relu_le: "2026-12-04", motif: "m" };
function db() {
  const d = openDb(":memory:");
  d.exec(`INSERT INTO brands (id, name) VALUES ('t','Test');
    INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at) VALUES ('t-1','t','Test 1','monde','a_verifier','x','x');
    INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES ('t-1','cameras','"50 Mpx + 50 Mpx + 50 Mpx"','annonce','Icecat',NULL,NULL,'autorise');`);
  return d;
}
const value = (d: ReturnType<typeof db>, key: string) => (d.prepare("SELECT value, level FROM specs WHERE model_id='t-1' AND key=?").get(key) as { value: string; level: string } | undefined);

describe("Corrections vérifiées", () => {
  it("appliquée seulement si la base contient exactement l'ancienne valeur", () => {
    const d = db();
    const c: VerifiedCorrection = { ...base, model_id: "t-1", key: "cameras", ancienne_valeur: "50 Mpx + 50 Mpx + 50 Mpx", nouvelle_valeur: "50 Mpx principal" };
    expect(applyCorrections(d, [c]).applied).toEqual(["t-1 cameras"]);
    expect(value(d, "cameras")).toMatchObject({ value: '"50 Mpx principal"', level: "officiel" });
    // Second passage : rien à faire, rien d'ignoré.
    expect(applyCorrections(d, [c])).toEqual({ applied: [], emptied: [], skipped: [] });
  });
  it("valeur de la source changée entre-temps : ignorée et signalée, rien n'est écrasé", () => {
    const d = db();
    const r = applyCorrections(d, [{ ...base, model_id: "t-1", key: "cameras", ancienne_valeur: "autre valeur", nouvelle_valeur: "50 Mpx principal" }]);
    expect(r.applied).toEqual([]);
    expect(r.skipped[0]).toMatch(/t-1 cameras/);
    expect(value(d, "cameras")?.value).toBe('"50 Mpx + 50 Mpx + 50 Mpx"');
  });
  it("ancienne valeur null : seulement un champ vide", () => {
    const d = db();
    expect(applyCorrections(d, [{ ...base, model_id: "t-1", key: "ip", ancienne_valeur: null, nouvelle_valeur: "IP64" }]).applied).toEqual(["t-1 ip"]);
    expect(value(d, "ip")?.value).toBe('"IP64"');
  });
  it("fichier versionné lisible, chaque entrée tracée", () => {
    const list = readCorrections();
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) {
      expect(c.source_url).toMatch(/^https:\/\//);
      expect(c.citation.length).toBeGreaterThan(10);
      expect(c.relu_le).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it("inconnue vérifiée : une valeur non officielle qui remplit le champ est retirée, une valeur officielle est signalée sans être touchée", () => {
    const d = db();
    d.exec(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES ('t-1','screen_tech','"LCD"','annonce','Tableau',NULL,NULL,'editorial');
      INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES ('t-1','ip','"IP68"','annonce','Page officielle',NULL,NULL,'officiel');`);
    const r = applyCorrections(d, [
      { ...base, model_id: "t-1", key: "screen_tech", ancienne_valeur: "Dot Drop", nouvelle_valeur: null },
      { ...base, model_id: "t-1", key: "ip", ancienne_valeur: null, nouvelle_valeur: null },
      { ...base, model_id: "t-1", key: "resolution", ancienne_valeur: null, nouvelle_valeur: null },
    ]);
    expect(r.emptied).toHaveLength(1);
    expect(value(d, "screen_tech")).toBeUndefined();
    expect(r.skipped[0]).toMatch(/t-1 ip .*à examiner/);
    expect(value(d, "ip")?.value).toBe('"IP68"');
  });
  it("types d'écran vidés dans l'archive mi.com : 10 inconnues vérifiées, 8 levées avec trace (7 par une FAQ officielle au lot n°27, REDMI 17C 5G par décision éditoriale du 11-12-2026)", () => {
    const unknown = readCorrections().filter((c) => c.nouvelle_valeur === null).map((c) => `${c.model_id} ${c.key}`);
    expect(unknown.filter((u) => u.endsWith("screen_tech"))).toHaveLength(10);
    expect(unknown).toEqual(expect.arrayContaining(["nothing-phone-2a-plus resolution", "xiaomi-13-lite ip", "xiaomi-18-pro screen_tech"]));
    const journal = JSON.parse(fs.readFileSync("data/sources/xiaomi-archive-corrections.json", "utf8")).corrections as VerifiedCorrection[];
    const lifted = journal.filter((c) => c.levee);
    expect(lifted.map((c) => c.model_id).sort()).toEqual(["poco-c85", "redmi-15", "redmi-15-5g", "redmi-15c", "redmi-15c-5g", "redmi-17", "redmi-17c-5g", "xiaomi-mix-flip"]);
    for (const c of lifted) {
      expect(c.nouvelle_valeur).toBeNull(); // la décision d'origine reste journalisée
      const fix = readCorrections().find((x) => x.model_id === c.model_id && x.key === c.key && x.nouvelle_valeur !== null);
      expect(fix?.nouvelle_valeur).toEqual(c.levee!.valeur);
      expect(fix?.ancienne_valeur).toBeNull();
    }
  });
});
