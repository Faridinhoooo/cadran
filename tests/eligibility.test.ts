// Règle de publication préparée : 5G + France (sans borne 2023) + 24 mois de correctifs. Non appliquée par défaut.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decideEligibility, evaluateEligibility, publishUntil, readSupportReleves, type EligibilityInput } from "../scripts/eligibility";
import { publicationRuleFrom, publishedModelSql, type CatalogPolicy } from "../src/lib/catalog-policy";
import { openDb } from "../src/lib/db";

const TODAY = "2026-12-04";
const base: EligibilityInput = { net5g: "oui", france: { kind: "boutique officielle", url: "https://x", date: "2021-03-01" }, support: null, minimumB: null, eprelBound: null };
const sup = (end: string) => ({ end, kind: "échéance minimale officielle", source: "s", url: "https://s" });

describe("règle préparée : décision", () => {
  it("24 mois restants ou plus : éligible, avec la date limite de publication", () => {
    const d = decideEligibility({ ...base, support: sup("2029-06-01") }, TODAY);
    expect(d).toMatchObject({ decision: "éligible", monthsLeft: 29, until: "2027-06-01" });
  });
  it("minimum garanti insuffisant ou échu : en attente, jamais « fin de support »", () => {
    expect(decideEligibility({ ...base, support: sup("2028-11-01") }, TODAY)).toMatchObject({ decision: "en attente de vérification", supportStatus: "minimum garanti < 24 mois" });
    const d = decideEligibility({ ...base, support: sup("2025-01") }, TODAY);
    expect(d).toMatchObject({ decision: "en attente de vérification", supportStatus: "minimum garanti échu" });
    expect(d.reason).toMatch(/fin non confirmée/);
  });
  it("seule une fin confirmée par la source exclut", () => {
    expect(decideEligibility({ ...base, support: { ...sup("2028-11-01"), confirmed: true } }, TODAY)).toMatchObject({ decision: "exclu", supportStatus: "fin confirmée < 24 mois" });
    expect(decideEligibility({ ...base, support: { ...sup("2031-01-01"), confirmed: true } }, TODAY).decision).toBe("éligible");
  });
  it("calcul dynamique : le même modèle sort quand la date du jour avance", () => {
    expect(decideEligibility({ ...base, support: sup("2029-01-01") }, "2026-12-04").decision).toBe("éligible");
    expect(decideEligibility({ ...base, support: sup("2029-01-01") }, "2027-01-02").decision).toBe("en attente de vérification");
  });
  it("sans échéance : en attente, jamais une date inventée", () => {
    const d = decideEligibility(base, TODAY);
    expect(d).toMatchObject({ decision: "en attente de vérification", end: null, monthsLeft: null, until: null });
  });
  it("borne basse légale EPREL : éligible si elle laisse 24 mois, sinon en attente (jamais exclu)", () => {
    expect(decideEligibility({ ...base, eprelBound: "2030-06-20" }, TODAY)).toMatchObject({ decision: "éligible", until: "2028-06-20" });
    expect(decideEligibility({ ...base, eprelBound: "2028-06-20" }, TODAY).decision).toBe("en attente de vérification");
  });
  it("niveau B : information seulement, jamais éligible ni exclu", () => {
    expect(decideEligibility({ ...base, minimumB: { end: "2028-08-11", source: "b", url: "https://b" } }, TODAY)).toMatchObject({ decision: "en attente de vérification", supportStatus: "minimum garanti < 24 mois" });
    expect(decideEligibility({ ...base, minimumB: { end: "2032-01-01", source: "b", url: "https://b" } }, TODAY).decision).toBe("en attente de vérification");
  });
  it("EPREL peut compléter un minimum officiel trop court ; une échéance officielle prime sur un minimum B", () => {
    expect(decideEligibility({ ...base, support: sup("2027-06-01"), eprelBound: "2030-06-20" }, TODAY).decision).toBe("éligible");
    expect(decideEligibility({ ...base, support: sup("2031-01-01"), minimumB: { end: "2027-01-01", source: "b", url: "https://b" } }, TODAY).decision).toBe("éligible");
  });
  it("5G et France d'abord ; la preuve France n'a plus de borne de date", () => {
    expect(decideEligibility({ ...base, net5g: "non", support: sup("2031-01-01") }, TODAY)).toMatchObject({ decision: "exclu", supportStatus: "non examiné" });
    expect(decideEligibility({ ...base, net5g: "inconnu", support: sup("2031-01-01") }, TODAY).decision).toBe("indéterminé");
    expect(decideEligibility({ ...base, france: null, support: sup("2031-01-01") }, TODAY).decision).toBe("indéterminé");
    expect(decideEligibility({ ...base, support: sup("2031-01-01") }, TODAY).decision).toBe("éligible"); // preuve France de 2021
  });
  it("date limite de publication à la précision de l'échéance", () => {
    expect(publishUntil("2030-09-10")).toBe("2028-09-10");
    expect(publishUntil("2030-09")).toBe("2028-09-01");
  });
});

describe("relevés de support versionnés", () => {
  const R = readSupportReleves();
  it("chaque relevé a un niveau, une source https et une date au format attendu", () => {
    expect(R.length).toBeGreaterThan(0);
    for (const r of R) {
      expect(["A", "B", "R"]).toContain(r.tier);
      expect(r.url).toMatch(/^https:\/\//);
      if (r.fin) expect(r.fin).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
    }
  });
  it("un seul relevé par modèle", () => {
    const ids = R.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("règle préparée : réglage et filtrage", () => {
  it("règle versionnée : France + 24 mois, 4G acceptée ; variable locale ignorée sur Vercel", () => {
    const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "sources", "catalog-policy.json"), "utf8"));
    expect(j.publicationRule).toBe("france_support24");
    expect(publicationRuleFrom("france_support24", {})).toBe("france_support24");
    expect(publicationRuleFrom("actuelle", { CATALOG_PUBLICATION_RULE: "5g_france_support24" })).toBe("5g_france_support24");
    expect(publicationRuleFrom("actuelle", { CATALOG_PUBLICATION_RULE: "5g_france_support24", VERCEL: "1" })).toBe("actuelle");
    expect(publicationRuleFrom("autre", {})).toBe("actuelle");
  });
  it("calcul en base puis filtrage à la date de la requête, sans toucher à catalog_audit", () => {
    const db = openDb(":memory:");
    db.exec(`INSERT INTO brands (id, name) VALUES ('b','B');
      INSERT INTO models (id, brand_id, name, release_scope, fr_status, fr_source, created_at, updated_at, is_test) VALUES
        ('long','b','Long','monde','confirme','Prélèvement ANFR https://anfr.example/1','x','x',0),
        ('court','b','Court','monde','confirme','Prélèvement ANFR https://anfr.example/2','x','x',0),
        ('inconnu','b','Inconnu','monde','confirme','Prélèvement ANFR https://anfr.example/3','x','x',0),
        ('quatreg','b','QuatreG','monde','confirme','Prélèvement ANFR https://anfr.example/4','x','x',0);
      INSERT INTO catalog_audit (model_id, decision, public, net5g, updated_at) VALUES ('long','publiée',1,'oui','x'), ('court','publiée',1,'oui','x'), ('inconnu','publiée',1,'oui','x'), ('quatreg','exclue',0,'non','x');
      INSERT INTO support (model_id, security_end, security_end_confirmed, source_name, source_url, level) VALUES
        ('long','2030-01-01',0,'s','https://s','officiel'), ('court','2027-06-01',0,'s','https://s','officiel'), ('quatreg','2030-01-01',0,'s','https://s','officiel');`);
    expect(evaluateEligibility(db, TODAY, [])).toEqual({
      "éligible": 1, "en attente de vérification": 2, exclu: 1,
      "4G acceptée : éligible": 2, "4G acceptée : en attente de vérification": 2,
    });
    expect(db.prepare("SELECT support_status FROM catalog_eligibility WHERE model_id='court'").get()).toEqual({ support_status: "minimum garanti < 24 mois" });
    const p = (rule: CatalogPolicy["publicationRule"]): CatalogPolicy => ({ publishOnlyPriced: false, acceptStartingPrices: false, maxOfferAgeDays: 3, publicationFilter: "aucun", publicationRule: rule });
    const visible = (rule: CatalogPolicy["publicationRule"], now: string) =>
      (db.prepare(`SELECT m.id FROM models m WHERE ${publishedModelSql(p(rule), new Date(now))} ORDER BY m.id`).all() as { id: string }[]).map((r) => r.id);
    expect(visible("actuelle", TODAY)).toEqual(["court", "inconnu", "long"]);
    expect(visible("5g_france_support24", TODAY)).toEqual(["long"]);
    expect(visible("5g_france_support24", "2028-01-02")).toEqual([]); // 2030-01-01 − 24 mois dépassé
    // 4G acceptée : le modèle 4G suivi 24 mois est publié ; la durée démontrée reste exigée.
    expect(visible("france_support24", TODAY)).toEqual(["long", "quatreg"]);
    expect(visible("france_support24", "2028-01-02")).toEqual([]);
    expect((db.prepare("SELECT COUNT(*) n FROM catalog_audit WHERE public=1").get() as { n: number }).n).toBe(3);
  });
});
