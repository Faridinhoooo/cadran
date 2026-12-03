// Étape C (filtrage public par statut éditorial) : désactivée par défaut, testable en local seulement, jamais destructive.
// Données fictives : base en mémoire.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { publicationFilterFrom, publishedModelSql, type CatalogPolicy } from "../src/lib/catalog-policy";
import { openDb } from "../src/lib/db";
import { evaluate } from "../src/lib/validation";

const policy = (f: CatalogPolicy["publicationFilter"]): CatalogPolicy => ({ publishOnlyPriced: false, acceptStartingPrices: false, maxOfferAgeDays: 3, publicationFilter: f });

describe("étape C : réglage", () => {
  it("désactivée dans le fichier versionné", () => {
    const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "catalog-policy.json"), "utf8"));
    expect(j.publicationFilter).toBe("aucun");
  });
  it("la variable locale permet le test, mais elle est ignorée sur Vercel", () => {
    expect(publicationFilterFrom("aucun", { CATALOG_PUBLICATION_FILTER: "conditions_remplies" })).toBe("conditions_remplies");
    expect(publicationFilterFrom("aucun", { CATALOG_PUBLICATION_FILTER: "conditions_remplies", VERCEL: "1" })).toBe("aucun");
    expect(publicationFilterFrom("valides", { VERCEL: "1" })).toBe("valides");
    expect(publicationFilterFrom("n'importe quoi", {})).toBe("aucun");
  });
});

describe("étape C : filtrage", () => {
  const db = openDb(":memory:");
  db.exec(`INSERT INTO brands (id, name) VALUES ('b','B');
    INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES
      ('valide','b','Valide','monde','confirme','x','x',0), ('pret','b','Prêt','monde','confirme','x','x',0), ('attente','b','Attente','monde','confirme','x','x',0);
    INSERT INTO catalog_audit (model_id, decision, public, updated_at) VALUES ('valide','ok',1,'x'), ('pret','ok',1,'x'), ('attente','ok',1,'x');
    INSERT INTO publication_status (model_id, status, conditions_ok, validated, commercial, updated_at) VALUES
      ('valide','PUBLISHED',1,1,'prix_verifie','x'), ('pret','PENDING',1,0,'aucune_offre','x'), ('attente','PENDING',0,0,'aucune_offre','x');`);
  const visible = (f: CatalogPolicy["publicationFilter"]) =>
    (db.prepare(`SELECT m.id FROM models m WHERE ${publishedModelSql(policy(f))} ORDER BY m.id`).all() as { id: string }[]).map((r) => r.id);
  it("aucun : toutes les fiches auditées", () => expect(visible("aucun")).toEqual(["attente", "pret", "valide"]));
  it("conditions remplies : validation manuelle faite ou non", () => expect(visible("conditions_remplies")).toEqual(["pret", "valide"]));
  it("valides : seulement les fiches validées à la main", () => expect(visible("valides")).toEqual(["valide"]));
  it("les fiches filtrées restent en base", () => expect(db.prepare("SELECT COUNT(*) n FROM models").get()).toEqual({ n: 3 }));
});

describe("photo signalée « incorrecte » : écartée, jamais comptée comme une erreur", () => {
  const base = (media: { url: string; source_url: string; provider: string; quality: string | null }[]) => ({
    id: "x", name: "X", brand_id: "x", brand_name: "X", release_date: "2026-09", release_level: "officiel", release_source: "s",
    audit: { decision: "publiée", reason: null, net5g: "oui", fr_kind: "boutique", fr_url: "https://x" }, officialName: null,
    specs: {}, configs: [], storageTraced: true, support: null, media, offers: [],
  });
  const bad = { url: "https://commons/x-serie.jpg", source_url: "https://commons/File:x-serie.jpg", provider: "Wikimedia Commons", quality: null };
  const icecat = { url: "https://icecat/x.jpg", source_url: "https://icecat/x", provider: "Icecat", quality: "photo" };
  const manual = { photos: { [bad.url]: "incorrecte" as const } };
  it("avec une autre photo exacte : aucun point photo", () => {
    expect(evaluate(base([bad, icecat]) as never, manual as never, "2026-12-03").issues.filter((i) => i.category === "photo")).toEqual([]);
  });
  it("seule photo écartée : photo manquante, comme sans photo", () => {
    expect(evaluate(base([bad]) as never, manual as never, "2026-12-03").issues.find((i) => i.category === "photo")?.code).toBe("photo");
  });
});
