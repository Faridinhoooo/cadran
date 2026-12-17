// Dernières données valides : un échec temporaire d'une source ne retire aucun smartphone vérifié.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db";
import { reliableOfferSql, type CatalogPolicy } from "../src/lib/catalog-policy";
import { auditCatalog } from "../scripts/audit";
import { saveOffers, type OfferInput } from "../scripts/import";
import { KEPT, mergeAcquiredProofs, mergeAcquiredSupport, pageCache, readAcquiredSupport, restoreAcquiredSupport, readAcquiredProofs, readOfferSnapshot, readSourceSnapshot, writeOfferSnapshot, writeSourceSnapshot } from "../scripts/last-valid";

const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "pickjust-")); fs.mkdirSync(path.join(d, "data", "sources"), { recursive: true }); return d; };
const offer = (o: Partial<OfferInput> = {}): OfferInput => ({
  id: "samsung-fr:galaxy-test-256gb", modelId: "samsung-galaxy-test", storageGb: 256, condition: "neuf", seller: "Samsung", platform: "samsung.com/fr",
  price: 999, shipping: 0, mandatoryFees: 0, shippingStatus: "gratuite_annoncee", shippingNote: null, stock: "en_stock", color: null, grade: null,
  batteryNote: null, warranty: null, returnsPolicy: null, url: "https://www.samsung.com/fr/smartphones/galaxy-test/buy/", source: "samsung-fr",
  create: { brand: "samsung", brandName: "Samsung", name: "Galaxy Test", product: "samsung-mobile", os: "android" }, ...o,
});
const db = () => { const d = openDb(":memory:"); d.exec("INSERT INTO brands (id, name) VALUES ('samsung','Samsung')"); return d; };
const stats = () => ({ added: 0, updated: 0, notes: [] as string[] });

describe("relevés des boutiques officielles", () => {
  it("enregistrés seulement en local et pour les boutiques protégées", () => {
    const root = tmp();
    expect(writeOfferSnapshot("samsung-fr", [offer()], "2026-12-04", root, {})).toBe(true);
    expect(readOfferSnapshot("samsung-fr", root)?.releve_le).toBe("2026-12-04");
    expect(writeOfferSnapshot("samsung-fr", [offer()], "2026-12-05", root, { VERCEL: "1" })).toBe(false);
    expect(writeOfferSnapshot("flux-x", [offer()], "2026-12-05", root, {})).toBe(false);
    expect(writeOfferSnapshot("samsung-fr", [], "2026-12-05", root, {})).toBe(false); // un relevé vide n'écrase jamais le dernier valide
    expect(readOfferSnapshot("samsung-fr", root)?.releve_le).toBe("2026-12-04");
  });
  it("rejeu après échec : fiche et preuve de vente conservées, offre indisponible, aucun prix fiable", () => {
    const d = db();
    saveOffers(d, "samsung-fr", [offer()], stats(), { asOf: "2026-12-04T00:00:00.000Z" });
    expect(d.prepare("SELECT fr_status, fr_source FROM models WHERE id='samsung-galaxy-test'").get()).toMatchObject({ fr_status: "confirme", fr_source: expect.stringContaining("relevé du 2026-12-04") });
    expect(d.prepare("SELECT available, checked_at FROM offers").get()).toEqual({ available: 0, checked_at: "2026-12-04T00:00:00.000Z" });
    const p: CatalogPolicy = { publishOnlyPriced: false, acceptStartingPrices: false, maxOfferAgeDays: 3, publicationFilter: "aucun" };
    expect((d.prepare(`SELECT COUNT(*) n FROM offers o WHERE ${reliableOfferSql(p, new Date("2026-12-06T12:00:00Z"))}`).get() as { n: number }).n).toBe(0);
  });
  it("le rejeu n'écrase jamais une offre plus récente", () => {
    const d = db();
    saveOffers(d, "samsung-fr", [offer({ price: 899 })], stats());
    saveOffers(d, "samsung-fr", [offer({ price: 999 })], stats(), { asOf: "2026-11-01T00:00:00.000Z" });
    expect(d.prepare("SELECT price, available FROM offers").get()).toEqual({ price: 899, available: 1 });
  });
  it("fiche renommée depuis : l'identifiant d'origine est conservé", () => {
    const d = db();
    saveOffers(d, "samsung-fr", [offer({ create: { brand: "samsung", brandName: "Samsung", name: "Galaxy Test (nom officiel)", product: "samsung-mobile", os: "android" } })], stats(), { asOf: "2026-12-04T00:00:00.000Z" });
    expect(d.prepare("SELECT id FROM models").all()).toEqual([{ id: "samsung-galaxy-test" }]);
  });
});

describe("réponses des sources d'inventaire (endoflife.date)", () => {
  it("dernière réponse valide relue, jamais écrite sur Vercel", () => {
    const root = tmp();
    expect(writeSourceSnapshot("endoflife-pixel", { result: { releases: [1] } }, "2026-12-04", root, {})).toBe(true);
    expect(readSourceSnapshot("endoflife-pixel", root)).toEqual({ source: "endoflife-pixel", releve_le: "2026-12-04", data: { result: { releases: [1] } } });
    expect(writeSourceSnapshot("endoflife-pixel", {}, "2026-12-05", root, { VERCEL: "1" })).toBe(false);
  });
});

describe("fiches officielles OPPO et realme", () => {
  it("dernier relevé valide repris avec sa date, jamais écrit sur Vercel", () => {
    const root = tmp();
    const c = pageCache<{ url: string }>("oppo", "2026-12-04", root, {});
    c.keep("find-x9", { url: "https://www.oppo.com/fr/x" });
    c.save();
    expect(pageCache<{ url: string }>("oppo", "2026-12-05", root, {}).get("find-x9")).toEqual({ url: "https://www.oppo.com/fr/x", releve_le: "2026-12-04" });
    const v = pageCache<{ url: string }>("oppo", "2026-12-06", root, { VERCEL: "1" });
    v.keep("find-x9", { url: "https://autre" });
    v.save();
    expect(pageCache<{ url: string }>("oppo", "2026-12-07", root, {}).get("find-x9")?.releve_le).toBe("2026-12-04");
    expect(pageCache<{ url: string }>("oppo", "2026-12-07", root, {}).get("absent")).toBeNull();
  });
});

describe("preuves acquises de l'audit", () => {
  const base = () => {
    const d = db();
    d.exec("CREATE TABLE IF NOT EXISTS product_ids (scheme TEXT NOT NULL, value TEXT NOT NULL, model_id TEXT NOT NULL, storage_gb INTEGER, source TEXT NOT NULL, checked_at TEXT NOT NULL, PRIMARY KEY (scheme, value))");
    d.exec(`INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES
      ('a','samsung','A','monde','a_verifier','x','x',0), ('b','samsung','B','monde','a_verifier','x','x',0)`);
    return d;
  };
  const acquired = { a: { net5g: { url: "https://5g", source: "Samsung France", checked: "2026-12-04" }, france: { kind: "boutique officielle", url: "https://fr", date: "2026-12-04" }, vu_le: "2026-12-04" } };
  it("source indisponible : la dernière preuve valide garde le modèle publié, avec la mention", () => {
    const d = base();
    auditCatalog(d, { updated: 0, notes: [] }, acquired);
    const r = d.prepare("SELECT public, net5g_source, fr_kind FROM catalog_audit WHERE model_id='a'").get() as { public: number; net5g_source: string; fr_kind: string };
    expect(r.public).toBe(1);
    expect(r.net5g_source).toContain(KEPT);
    expect(r.fr_kind).toContain(KEPT);
    expect(d.prepare("SELECT public FROM catalog_audit WHERE model_id='b'").get()).toEqual({ public: 0 });
  });
  it("une preuve contraire du jour l'emporte (4G uniquement)", () => {
    const d = base();
    d.exec(`INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES ('a','five_g','false','annonce','Fiche','https://x','2026-12-05','officiel')`);
    auditCatalog(d, { updated: 0, notes: [] }, acquired);
    expect(d.prepare("SELECT decision, public FROM catalog_audit WHERE model_id='a'").get()).toEqual({ decision: "4G uniquement", public: 0 });
  });
  it("fusion : ajout seulement, une preuve reprise n'est jamais réenregistrée comme preuve du jour", () => {
    const root = tmp();
    const d = base();
    auditCatalog(d, { updated: 0, notes: [] }, acquired);
    expect(mergeAcquiredProofs(d, "2026-12-05", root, {})).toBe(0);
    expect(readAcquiredProofs(root)).toEqual({});
    fs.writeFileSync(path.join(root, "data", "sources", "preuves-acquises.json"), JSON.stringify({ models: acquired }));
    const d2 = base(); // aucune preuve aujourd'hui pour « a »
    auditCatalog(d2, { updated: 0, notes: [] }, {});
    mergeAcquiredProofs(d2, "2026-12-06", root, {});
    expect(readAcquiredProofs(root).a).toEqual(acquired.a); // jamais retirée
    expect(mergeAcquiredProofs(d2, "2026-12-06", root, { VERCEL: "1" })).toBe(0);
  });
});

describe("échéances officielles déjà établies", () => {
  const withModel = () => {
    const d = db();
    d.exec(`INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES ('a','samsung','A','monde','a_verifier','x','x',0)`);
    return d;
  };
  const kept = { a: { security_end: "2031-01-31", security_end_precision: "jour", security_end_confirmed: 0, source_name: "Open Icecat", source_url: "https://icecat", level: "officiel", checked_at: "2026-12-04", vu_le: "2026-12-04" } };
  it("reprise si le relevé du jour n'a qu'une échéance communautaire, avec la mention et sans la confirmer", () => {
    const d = withModel();
    d.exec(`INSERT INTO support (model_id, security_end, source_name, level) VALUES ('a','2031-01-24','endoflife.date','communautaire')`);
    expect(restoreAcquiredSupport(d, kept)).toEqual(["a"]);
    expect(d.prepare("SELECT security_end, security_end_confirmed, level, source_name FROM support").get()).toEqual({ security_end: "2031-01-31", security_end_confirmed: 0, level: "officiel", source_name: `Open Icecat (${KEPT}, vue le 2026-12-04)` });
  });
  it("une échéance officielle du jour l'emporte toujours", () => {
    const d = withModel();
    d.exec(`INSERT INTO support (model_id, security_end, source_name, level) VALUES ('a','2032-01-01','Samsung','officiel')`);
    expect(restoreAcquiredSupport(d, kept)).toEqual([]);
    expect(d.prepare("SELECT security_end FROM support").get()).toEqual({ security_end: "2032-01-01" });
  });
  it("enregistrement : officiel seulement, jamais une échéance reprise, jamais sur Vercel", () => {
    const root = tmp();
    const d = withModel();
    d.exec(`INSERT INTO support (model_id, security_end, source_name, level) VALUES ('a','2031-01-24','endoflife.date','communautaire')`);
    expect(mergeAcquiredSupport(d, "2026-12-05", root, {})).toBe(0);
    restoreAcquiredSupport(d, kept);
    expect(mergeAcquiredSupport(d, "2026-12-05", root, {})).toBe(0);
    d.exec(`UPDATE support SET source_name='Google', security_end='2030-10-01'`);
    expect(mergeAcquiredSupport(d, "2026-12-05", root, {})).toBe(1);
    expect(readAcquiredSupport(root).a.security_end).toBe("2030-10-01");
    expect(mergeAcquiredSupport(d, "2026-12-06", root, { VERCEL: "1" })).toBe(0);
  });
});

describe("calcul dynamique entre deux déploiements", () => {
  it("toutes les pages qui listent des smartphones sont rendues à chaque requête", () => {
    const files = ["page.tsx", "catalogue/page.tsx", "comparer/page.tsx", "resultats/page.tsx", "telephone/[id]/page.tsx", "classement/page.tsx",
      "meilleurs-smartphones/page.tsx", "meilleurs-smartphones/[budget]/page.tsx", "duel/[slug]/page.tsx", "sitemap.ts", "api/modeles/route.ts", "api/prix/route.ts"];
    for (const f of files) expect(fs.readFileSync(path.join(process.cwd(), "src", "app", f), "utf8"), f).toContain('export const dynamic = "force-dynamic"');
  });
});

it("conserve la date des offres manuelles et refuse les dates absentes ou futures", () => {
  const d = db();
  const checkedAt = "2026-01-03T10:00:00.000Z";
  for (const date of [checkedAt, checkedAt, undefined, "2099-01-01T00:00:00.000Z"]) {
    const run = stats();
    saveOffers(d, "manuel", [offer({ checkedAt: date, price: date === checkedAt ? 149 : 99 })], run);
  }
  expect(d.prepare("SELECT price,checked_at FROM offers").all()).toEqual([{price:149,checked_at:checkedAt}]);
  d.close();
});
