// Relevés consolidés du 04-12-2026 : ajouts vérifiés seulement, jamais d'écrasement.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db";
import { importReleves } from "../scripts/tableau";
import { isSuspectSpec } from "../scripts/spec-guard";
import { readCorrections } from "../scripts/corrections";

const FILE = path.join(process.cwd(), "data", "sources", "releves-consolides-2026-12-04.json");
const data = JSON.parse(fs.readFileSync(FILE, "utf8")) as {
  checked_at: string; sources: Record<string, string>;
  models: Record<string, { src: string; url: string; values: Record<string, unknown>; replaceEditorial?: string[]; correctAuthorized?: string[]; configs?: { storage: number; ram: number | null }[] }>;
};

describe("Relevés consolidés du 04-12-2026", () => {
  it("chaque modèle cite une source déclarée et une adresse https", () => {
    expect(data.checked_at).toBe("2026-12-04");
    for (const m of Object.values(data.models)) {
      expect(data.sources[m.src]).toBeTruthy();
      expect(m.url).toMatch(/^https:\/\//);
    }
  });
  it("aucune correction ni remplacement : ajouts dans les champs vides seulement", () => {
    for (const m of Object.values(data.models)) {
      expect(m.replaceEditorial).toBeUndefined();
      expect(m.correctAuthorized).toBeUndefined();
    }
  });
  it("aucune valeur suspecte pour le garde-fou, aucun recouvrement avec les corrections vérifiées", () => {
    const touched = new Set(readCorrections().map((c) => `${c.model_id} ${c.key}`));
    for (const [id, m] of Object.entries(data.models)) {
      for (const [k, v] of Object.entries(m.values)) {
        expect(isSuspectSpec(k, v), `${id} ${k}`).toBe(false);
        expect(touched.has(`${id} ${k}`), `${id} ${k}`).toBe(false);
      }
    }
  });
  it("les valeurs à source introuvable sont tenues à l'écart (Galaxy A33 5G)", () => {
    expect(data.models["samsung-galaxy-a33-5g"]).toBeUndefined();
  });
  it("l'importateur complète un champ vide et ne touche pas une valeur déjà présente", () => {
    const [id, m] = Object.entries(data.models).find(([, x]) => Object.keys(x.values).length >= 2)!;
    const [k1, k2] = Object.keys(m.values);
    const db = openDb(":memory:");
    db.exec(`INSERT INTO brands (id, name) VALUES ('${id.split("-")[0]}','B')`);
    db.prepare("INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at) VALUES (?,?,?,'monde','a_verifier','x','x')").run(id, id.split("-")[0], id);
    db.prepare("INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES (?,?,?,'annonce','Existant',NULL,NULL,'editorial')").run(id, k1, JSON.stringify("valeur existante"));
    const r = importReleves(db, FILE);
    expect(r.replaced).toBe(0);
    const get = (k: string) => db.prepare("SELECT value, level FROM specs WHERE model_id=? AND key=?").get(id, k) as { value: string; level: string };
    expect(get(k1).value).toBe(JSON.stringify("valeur existante"));
    expect(get(k2)).toMatchObject({ value: JSON.stringify(m.values[k2]), level: "officiel" });
    // Idempotent.
    expect(importReleves(db, FILE)).toMatchObject({ filled: 0, replaced: 0, configs: 0 });
  });
});
