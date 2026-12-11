import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { applyVerifiedConfigs, couplesText, readVerifiedConfigs } from "../scripts/configurations";

function db() {
  const d = new DatabaseSync(":memory:");
  d.exec(`CREATE TABLE configs (id TEXT PRIMARY KEY, model_id TEXT, storage_gb INTEGER, ram_gb INTEGER);
    CREATE TABLE specs (model_id TEXT, key TEXT, value TEXT, kind TEXT, source_name TEXT, source_url TEXT, checked_at TEXT, level TEXT, PRIMARY KEY (model_id, key, kind));`);
  for (const [s, r] of [[128, 8], [256, 8]]) d.prepare("INSERT INTO configs VALUES (?,?,?,?)").run(`m-${s}`, "m", s, r);
  return d;
}
const entry = { model_id: "m", couples: [[6, 128], [8, 128], [8, 256]] as [number, number][], source_url: "https://example.test/specs/", relu_le: "2026-12-11", citation: "test" };

describe("configurations vérifiées (mémoire vive par capacité)", () => {
  it("garde une mémoire vive inconnue quand une capacité existe avec plusieurs mémoires vives", () => {
    const d = db();
    expect(applyVerifiedConfigs(d, [entry]).applied).toEqual(["m"]);
    const rows = d.prepare("SELECT storage_gb, ram_gb FROM configs ORDER BY storage_gb").all();
    expect(rows).toEqual([{ storage_gb: 128, ram_gb: null }, { storage_gb: 256, ram_gb: 8 }]);
    const spec = d.prepare("SELECT value, level FROM specs WHERE key='ram_configs'").get() as { value: string; level: string };
    expect(JSON.parse(spec.value)).toBe("6 Go + 128 Go · 8 Go + 128 Go · 8 Go + 256 Go");
  });

  it("ne crée ni ne retire de capacité si le relevé diffère de la base", () => {
    const d = db();
    const r = applyVerifiedConfigs(d, [{ ...entry, couples: [[8, 256], [12, 512]] }]);
    expect(r.applied).toEqual([]);
    expect(r.skipped[0]).toMatch(/128\/256/);
    expect(d.prepare("SELECT COUNT(*) n FROM configs").get()).toEqual({ n: 2 });
  });

  it("formate les couples par stockage puis mémoire vive", () => {
    expect(couplesText([[12, 512], [8, 256], [8, 512]])).toBe("8 Go + 256 Go · 8 Go + 512 Go · 12 Go + 512 Go");
  });

  it("le relevé couvre les 23 fiches Redmi, sans doublon", () => {
    const list = readVerifiedConfigs();
    expect(new Set(list.map((c) => c.model_id)).size).toBe(list.length);
    expect(list.filter((c) => c.model_id.startsWith("redmi-")).length).toBe(23);
  });
});
