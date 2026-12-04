// mi.com refuse les robots : aucune requête, aucune identité de navigateur ; les fiches gardent les relevés archivés, sans prix.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { openDb } from "../src/lib/db";
import { accessRefused, assertAllowed } from "../src/lib/user-agent";
import { importXiaomiArchive, readXiaomiArchive, type XiaomiArchive } from "../scripts/xiaomi-archive";
import { isStale } from "../src/lib/price-history";

describe("accès automatisés", () => {
  it("aucune requête vers mi.com, les autres domaines restent permis", () => {
    expect(accessRefused("https://www.mi.com/fr/product/redmi-15-5g/")).toBe(true);
    expect(accessRefused("https://ams-go.buy.mi.com/fr/v2/item/productdetail?tag=x")).toBe(true);
    expect(accessRefused("https://trust.mi.com/misrc/updates")).toBe(false);
    expect(accessRefused("https://www.samsung.com/fr/")).toBe(false);
    expect(() => assertAllowed("https://www.mi.com/fr/")).toThrow(/refusé/);
  });
  it("aucun script n'imite un navigateur", () => {
    for (const dir of ["scripts", path.join("src", "lib")])
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".ts")))
        expect(fs.readFileSync(path.join(dir, f), "utf8"), f).not.toMatch(/Mozilla\/5\.0/);
  });
});

describe("archive Xiaomi", () => {
  it("le fichier versionné ne contient aucun prix", () => {
    const a = readXiaomiArchive()!;
    expect(a.models.length).toBeGreaterThan(50);
    expect(JSON.stringify(a)).not.toMatch(/"price"|€/);
  });
  const archive: XiaomiArchive = { archived_at: "2026-12-03", models: [{
    id: "redmi-t", brand_id: "redmi", series: { id: "redmi-t-serie", name: "T" }, name: "T", family: "T", os: "android", form_factor: "classique",
    france: "Page produit Xiaomi France : https://www.mi.com/fr/product/t/", release: null, discontinued: false,
    specs: [{ key: "battery_mah", value: "5000", kind: "annonce", source_name: "Xiaomi France — caractéristiques (mi.com/fr)", source_url: "https://www.mi.com/fr/product/t/specs/", checked_at: "2026-11-24", level: "officiel" },
      { key: "weight_g", value: "190", kind: "annonce", source_name: "Xiaomi France — caractéristiques (mi.com/fr)", source_url: "https://www.mi.com/fr/product/t/specs/", checked_at: "2026-11-24", level: "officiel" }],
    configs: [{ storage: 128, ram: 4 }],
  }] };
  it("recrée la fiche, ses capacités et ses valeurs datées, sans écraser une valeur vérifiée", () => {
    const db = openDb(":memory:");
    db.exec(`INSERT INTO brands (id, name) VALUES ('redmi','REDMI')`);
    const stats = { added: 0, updated: 0, notes: [] as string[] };
    importXiaomiArchive(db, stats, archive);
    db.prepare("UPDATE specs SET value='200', level='verifie' WHERE key='weight_g'").run();
    importXiaomiArchive(db, stats, archive);
    expect(db.prepare("SELECT fr_status FROM models WHERE id='redmi-t'").get()).toEqual({ fr_status: "confirme" });
    expect(db.prepare("SELECT key, value, checked_at FROM specs ORDER BY key").all()).toEqual([
      { key: "battery_mah", value: "5000", checked_at: "2026-11-24" }, { key: "weight_g", value: "200", checked_at: "2026-11-24" }]);
    expect(db.prepare("SELECT id, ram_gb FROM configs").all()).toEqual([{ id: "redmi-t-128", ram_gb: 4 }]);
    expect(db.prepare("SELECT COUNT(*) n FROM offers").get()).toEqual({ n: 0 });
  });
  it("marque absente ou exclue : rien n'est recréé", () => {
    const db = openDb(":memory:");
    importXiaomiArchive(db, { added: 0, updated: 0, notes: [] }, archive);
    expect(db.prepare("SELECT COUNT(*) n FROM models").get()).toEqual({ n: 0 });
  });
});

describe("historique des prix", () => {
  it("un relevé de plus de 3 jours n'est plus un prix actuel", () => {
    expect(isStale("2026-12-01", new Date("2026-12-03T12:00:00Z"))).toBe(false);
    expect(isStale("2026-11-25", new Date("2026-12-03T12:00:00Z"))).toBe(true);
  });
});

describe("identifiants candidats Xiaomi", () => {
  const f = JSON.parse(fs.readFileSync(path.join("data", "sources", "identifiants-candidats.json"), "utf8")) as { identifiers: { scheme: string; value: string; status: string; regulatory_ref: string | null }[] };
  const ok13 = (e: string) => /^\d{13}$/.test(e) && (10 - ([...e.slice(0, 12)].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10 === Number(e[12]);
  it("clés EAN-13 valides, aucun identifiant validé automatiquement, références réglementaires séparées", () => {
    for (const x of f.identifiers) {
      if (x.scheme === "gtin") expect(ok13(x.value), x.value).toBe(true);
      expect(["a_valider", "incomplet"]).toContain(x.status);
      expect(x.regulatory_ref ?? "").not.toContain(x.value);
    }
  });
  it("aucune correspondance validée sans décision manuelle", () => {
    const m = JSON.parse(fs.readFileSync(path.join("data", "sources", "correspondances-flux.json"), "utf8")) as { matches: { value: string }[] };
    const cand = new Set(f.identifiers.map((x) => x.value));
    expect(m.matches.filter((x) => cand.has(x.value))).toEqual([]);
  });
});

describe("Archive mi.com : valeurs corrigées le 04-12-2026", () => {
  it("plus aucune valeur d'écran, de puce ou de caméras suspecte, et chaque correction est journalisée avec son ancienne valeur", async () => {
    const { isSuspectSpec } = await import("../scripts/spec-guard");
    const archive = readXiaomiArchive()!;
    const suspects = archive.models.flatMap((m) => m.specs.filter((s) => isSuspectSpec(s.key, JSON.parse(s.value))).map((s) => `${m.id} ${s.key}`));
    expect(suspects).toEqual([]);
    const journal = JSON.parse((await import("node:fs")).readFileSync("data/sources/xiaomi-archive-corrections.json", "utf8")).corrections as { model_id: string; key: string; ancienne_valeur: unknown; nouvelle_valeur: unknown }[];
    expect(journal.length).toBe(38);
    for (const e of journal) {
      expect(e.ancienne_valeur).not.toBeNull();
      const spec = archive.models.find((m) => m.id === e.model_id)!.specs.find((s) => s.key === e.key && s.kind === "annonce");
      if (e.nouvelle_valeur === null) expect(spec).toBeUndefined();
      else expect(JSON.parse(spec!.value)).toEqual(e.nouvelle_valeur);
    }
  });
});
