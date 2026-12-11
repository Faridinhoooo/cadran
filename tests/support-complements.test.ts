// Compléments de support : une fiche « consultée » (aucune durée publiée) n'est complétée que sur arbitrage explicite.
import { describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db";
import { applySupportComplements, type SupportComplement } from "../scripts/support-complements";

function db() {
  const d = openDb(":memory:");
  d.exec(`INSERT INTO brands (id, name) VALUES ('t','Test');
    INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at) VALUES ('t-1','t','Test 1','monde','a_verifier','x','x');
    INSERT INTO support (model_id, source_name, source_url, checked_at, level) VALUES ('t-1','Aucune échéance datée publiée','https://example.test/','2026-12-01','consulte');`);
  return d;
}
const base: SupportComplement = {
  model_id: "t-1", champ: "upgrade_commitment", valeur: "6 ans de mises à jour Android", niveau: "officiel",
  perimetre: null, source_url: "https://example.test/buy", citation: "c", relu_le: "2026-12-11", statut: "a_appliquer",
};
const commitment = (d: ReturnType<typeof db>) => (d.prepare("SELECT upgrade_commitment, level FROM support WHERE model_id='t-1'").get() as { upgrade_commitment: string | null; level: string });

describe("Compléments de support sur une fiche « consultée »", () => {
  it("sans arbitrage : reste en attente, rien n'est écrit", () => {
    const d = db();
    const r = applySupportComplements(d, [base]);
    expect(r.applied).toEqual([]);
    expect(r.pending[0]).toMatch(/à arbitrer/);
    expect(commitment(d).upgrade_commitment).toBeNull();
  });
  it("avec arbitrage sur une entrée officielle : appliqué, niveau de la fiche inchangé", () => {
    const d = db();
    const r = applySupportComplements(d, [{ ...base, arbitrage: { le: "2026-12-11", par: "Farid", motif: "durée publiée" } }]);
    expect(r.applied).toEqual(["t-1 upgrade_commitment"]);
    expect(commitment(d)).toEqual({ upgrade_commitment: "6 ans de mises à jour Android", level: "consulte" });
  });
  it("un arbitrage ne fait pas passer un relevé éditorial", () => {
    const d = db();
    const r = applySupportComplements(d, [{ ...base, niveau: "editorial", arbitrage: { le: "2026-12-11", par: "Farid", motif: "x" } }]);
    expect(r.applied).toEqual([]);
    expect(commitment(d).upgrade_commitment).toBeNull();
  });
});
