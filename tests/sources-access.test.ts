// Accès aux sources : variantes Icecat exactes, index Icecat (préparé), EPREL avec ou sans clé, User-Agent identifié.
// Données fictives ou fixtures locales uniquement : aucun appel réseau.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkVariant, filterIndexLines, importIcecatVariants, mapIcecat, probeSamsungVariants, samsungBase, samsungRegion, type IcecatProduct } from "../scripts/icecat";
import { applyEprelReleve, eprelAuth, fetchEprel, linkByRegistration, EPREL_RELEVE_MAX_JOURS } from "../scripts/eprel";
import { botUserAgent } from "../src/lib/user-agent";
import { openDb } from "../src/lib/db";

const product = (code: string, over: Partial<IcecatProduct> = {}): IcecatProduct => ({
  GeneralInfo: { IcecatId: 1, Brand: "Samsung", BrandPartCode: code, GTIN: ["8806000000001"], Title: "Samsung Galaxy A56 5G 128 Go Graphite" },
  Image: { Pic500x500: "https://images.icecat.biz/main.jpg" },
  FeaturesGroups: [{ Features: [
    { Feature: { ID: "8730", Name: { Value: "Capacité de stockage interne" } }, PresentationValue: "128 Go" },
    { Feature: { ID: "7861", Name: { Value: "Capacité de la RAM" } }, PresentationValue: "8 Go" },
    { Feature: { ID: "1766", Name: { Value: "Couleur du produit" } }, PresentationValue: "Graphite" },
    { Feature: { ID: "17956", Name: { Value: "Nom de la couleur" } }, PresentationValue: "Awesome Graphite" },
  ] }],
  GTINs: [{ GTIN: "8806000000001", IsApproved: true }, { GTIN: "8806000000002", IsApproved: true }, { GTIN: "8806000000003", IsApproved: false }],
  Gallery: [
    { Pic500x500: "https://images.icecat.biz/main.jpg", IsMain: "Y", IsPrivate: "0", Type: "ProductImage" },
    { Pic500x500: "https://images.icecat.biz/dos.jpg", IsMain: "N", IsPrivate: "0", Type: "ProductImage" },
    { Pic500x500: "https://images.icecat.biz/prive.jpg", IsMain: "N", IsPrivate: "1", Type: "ProductImage" },
  ],
  ...over,
});

describe("Open Icecat : variantes exactes", () => {
  it("garde tous les EAN validés, la RAM, la couleur et la galerie publique seulement", () => {
    const m = mapIcecat(product("SM-A566BZKAEUB"));
    expect(m.gtins).toEqual(["8806000000001", "8806000000002"]);
    expect([m.storageGb, m.ramGb, m.colorName]).toEqual([128, 8, "Awesome Graphite"]);
    expect(m.gallery.map((g) => g.url)).toEqual(["https://images.icecat.biz/dos.jpg"]);
  });
  it("codes Samsung : base et marché", () => {
    expect(samsungBase("SM-A566BZKAEUB")).toBe("SM-A566B");
    expect(samsungRegion("SM-A566BZKAEUB")).toBe("EUB");
    expect(samsungRegion("SM-A566B")).toBeNull();
  });
  it("refuse une fiche dont la référence ou le titre ne correspondent pas", () => {
    expect(checkVariant(product("SM-A566BZKAEUB"), "SM-A566BZKAEUB", "Galaxy A56 5G", "SM-A566B").ok).toBe(true);
    expect(checkVariant(product("SM-A566BZKEEUB"), "SM-A566BZKAEUB", "Galaxy A56 5G", "SM-A566B")).toMatchObject({ ok: false, reason: expect.stringMatching(/au lieu de/) });
    const other = product("SM-A366BZKAEUB", { GeneralInfo: { IcecatId: 2, Brand: "Samsung", BrandPartCode: "SM-A366BZKAEUB", Title: "Samsung Galaxy A36 5G" } });
    expect(checkVariant(other, "SM-A366BZKAEUB", "Galaxy A56 5G", "SM-A566B").ok).toBe(false);
  });
  it("relevé : un fichier versionné, puis rattachement sans écraser un identifiant d'un autre modèle", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "icecat-"));
    fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
    fs.writeFileSync(path.join(root, "data", "sources", "samsung-codes.json"), JSON.stringify({ codes: { "samsung-galaxy-a56-5g": "SM-A566B" }, suffixes: ["ZKAEUB", "ZKEEUB", "LBAEUB"] }));
    const db = openDb(":memory:");
    db.exec(`INSERT INTO brands (id, name) VALUES ('samsung','Samsung');
      INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES
        ('samsung-galaxy-a56-5g','samsung','Galaxy A56 5G','monde','confirme','x','x',0), ('autre','samsung','Galaxy Autre','monde','confirme','x','x',0);`);
    const fetcher = async (q: { mpn: string } | { gtin: string }) => {
      const mpn = "mpn" in q ? q.mpn : "";
      if (mpn.endsWith("LBAEUB")) return { ok: false as const, reason: "absent" };
      return { ok: true as const, product: product(mpn, mpn.endsWith("ZKEEUB") ? { GTINs: [{ GTIN: "8806000000009", IsApproved: true }], GeneralInfo: { IcecatId: 3, Brand: "Samsung", BrandPartCode: mpn, GTIN: ["8806000000009"], Title: "Samsung Galaxy A56 5G 256 Go" } } : {}) };
    };
    const r = await probeSamsungVariants(db, root, { delayMs: 0, fetcher, log: () => {} });
    expect(r).toMatchObject({ requests: 3, variants: 2 });
    db.exec("INSERT INTO product_ids (scheme, value, model_id, storage_gb, source, checked_at) VALUES ('gtin','8806000000009','autre',256,'test','x')");
    const stats = { added: 0, updated: 0, notes: [] as string[] };
    importIcecatVariants(db, stats, root);
    expect(db.prepare("SELECT model_id FROM product_ids WHERE value='8806000000009'").get()).toEqual({ model_id: "autre" });
    expect(stats.notes.join(" ")).toMatch(/déjà rattaché/);
    expect(db.prepare("SELECT storage_gb, ram_gb, color, region FROM product_ids WHERE value='SM-A566BZKAEUB'").get()).toEqual({ storage_gb: 128, ram_gb: 8, color: "Awesome Graphite", region: "EUB" });
  });
  it("index Icecat (préparé) : lecture de l'en-tête et filtre par préfixe de référence", async () => {
    const lines = ["product_id\tupdated\tquality\tsupplier_id\tprod_id\tean_upcs", "1\tx\tICECAT\t2\tSM-A566BZKAEUB\t8806000000001;8806000000002", "2\tx\tICECAT\t3\tXYZ-1\t123"];
    expect(await filterIndexLines(lines, ["SM-A566B"])).toEqual([{ mpn: "SM-A566BZKAEUB", eans: ["8806000000001", "8806000000002"] }]);
  });
});

describe("EPREL : API officielle seulement avec clé, sinon relevé versionné daté", () => {
  it("sans clé : aucun appel", async () => {
    expect(eprelAuth({})).toBeNull();
    await expect(fetchEprel(null)).rejects.toThrow(/EPREL_API_KEY absente/);
    expect(eprelAuth({ EPREL_API_KEY: "k" })).toEqual({ "x-api-key": "k" });
    expect(eprelAuth({ EPREL_API_KEY: "k", EPREL_API_KEY_HEADER: "X-Autre" })).toEqual({ "X-Autre": "k" });
  });
  it(`relevé appliqué s'il a moins de ${EPREL_RELEVE_MAX_JOURS} jours, jamais au-delà`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "eprel-"));
    fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
    fs.writeFileSync(path.join(root, "data", "sources", "eprel-releve.json"), JSON.stringify({ _about: "", checked_at: "2026-11-30",
      models: { m1: { registration: "42", checked_at: "2026-11-30", values: { autonomy_h: 40, battery_mah: 4800, eu_repairability: "B" } } } }));
    const db = openDb(":memory:");
    db.exec(`INSERT INTO brands (id, name) VALUES ('b','B'); INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES ('m1','b','M1','monde','confirme','x','x',0);
      INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES ('m1','battery_mah','5000','annonce','Fabricant','https://x','x','officiel');`);
    const stats = { added: 0, updated: 0, notes: [] as string[] };
    expect(applyEprelReleve(db, stats, root, new Date("2027-03-01"))).toMatch(/trop ancien/);
    expect(db.prepare("SELECT COUNT(*) n FROM specs WHERE key='autonomy_h'").get()).toEqual({ n: 0 });
    expect(applyEprelReleve(db, stats, root, new Date("2026-12-03"))).toMatch(/appliqué à 1 fiches/);
    expect(db.prepare("SELECT value, source_url FROM specs WHERE key='autonomy_h'").get()).toEqual({ value: "40", source_url: "https://eprel.ec.europa.eu/screen/product/smartphonestablets20231669/42" });
    // La capacité publiée par le fabricant reste prioritaire.
    expect(db.prepare("SELECT value FROM specs WHERE key='battery_mah'").get()).toEqual({ value: "5000" });
  });
  it("mode clé : rattachement par numéro d'enregistrement déjà validé, sans écraser ni dédoubler", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "eprel-reg-"));
    fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true });
    fs.writeFileSync(path.join(root, "data", "sources", "eprel-releve.json"), JSON.stringify({ _about: "", checked_at: "2026-11-30", models: {
      m1: { registration: "42", checked_at: "x", values: {} }, m2: { registration: "43", checked_at: "x", values: {} },
      m3: { registration: "44", checked_at: "x", values: {} }, inconnu: { registration: "45", checked_at: "x", values: {} } } }));
    const rec = (n: number) => ({ eprelRegistrationNumber: String(n) }) as unknown as Parameters<typeof linkByRegistration>[0][number];
    const chosen = new Map([["m2", rec(99)], ["autre", rec(44)]]);
    expect(linkByRegistration([rec(42), rec(43), rec(44), rec(45)], chosen, root, new Set(["m1", "m2", "m3", "autre"]))).toBe(1);
    expect(chosen.get("m1")?.eprelRegistrationNumber).toBe("42"); // ajouté
    expect(chosen.get("m2")?.eprelRegistrationNumber).toBe("99"); // rattachement existant conservé
    expect(chosen.has("m3")).toBe(false); // fiche 44 déjà prise par un autre modèle
    expect(chosen.has("inconnu")).toBe(false); // modèle absent du catalogue
  });
});

describe("User-Agent des imports (politique Wikimedia)", () => {
  it("nomme le client et donne une adresse de contact publique, jamais un navigateur ni localhost", () => {
    expect(botUserAgent({})).toBe("PickJustCatalogBot/1.0 (+https://pickjust.vercel.app/contact) catalogue-smartphones-import");
    expect(botUserAgent({ SITE_URL: "http://localhost:3000" })).toContain("https://pickjust.vercel.app/contact");
    expect(botUserAgent({})).not.toMatch(/Mozilla|Chrome|Safari/);
  });
});
