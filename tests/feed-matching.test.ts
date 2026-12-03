// Propositions de rapprochement des flux marchands — DONNÉES FICTIVES uniquement :
// marque « Fictif », EAN à préfixe 200 (plage GS1 réservée à l'usage interne, jamais attribuée à un produit),
// base en mémoire et dossier temporaire. Rien n'est écrit dans data/ ni publié sur le site.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { feedToOffers, implicitNew, parseFeed, ramFromLabel, type FeedRow, type SetAside } from "../scripts/feeds";
import { decideProposal, importValidatedMatches, readMatches, readProposals, recordProposals } from "../scripts/feed-matching";
import { openDb } from "../src/lib/db";

const line = (o: unknown) => JSON.stringify(o);
// Lignes au format du flux enrichi Awin (format Google) : champs regroupés en sections, dernière ligne « meta ».
const JSONL = [
  line({ product_basic: { id: "F1", title: "[FICTIF] Fictif Phone 1 5G 8 Go RAM 256 Go Bleu", link: "https://example.test/f1", price: "299.00 EUR", availability: "in_stock", condition: "new", image_link: "https://img.example.test/f1.jpg" },
    identifiers: { gtin: "2000000000011", mpn: "FIC-P1-256-BL", brand: "Fictif" }, color: "Bleu",
    product_detail: [{ section_name: "Mémoire", attribute_name: "Capacité de stockage", attribute_value: "256 Go" }],
    certification: [{ certification_authority: "European_Commission", certification_name: "EPREL", certification_code: "999001" }],
    shipping: [{ country: "FR", price: "0.00 EUR" }] }),
  line({ product_basic: { id: "F2", title: "[FICTIF] Fictif Phone 1 5G 128 Go Noir", link: "https://example.test/f2", price: "249.00 EUR", availability: "in_stock" },
    identifiers: { gtin: "2000000000028", brand: "Fictif" }, color: "Noir" }),
  line({ product_basic: { id: "F3", title: "[FICTIF] Fictif Phone 1 5G 128 Go reconditionné grade A", link: "https://example.test/f3", price: "149.00 EUR" },
    identifiers: { gtin: "2000000000035", brand: "Fictif" } }),
  line({ product_basic: { id: "F4", title: "[FICTIF] Fictif Phone 1 5G 512 Go", link: "https://example.test/f4", price: "399.00 EUR", condition: "new" },
    identifiers: { gtin: "2000000000042", brand: "Fictif" } }),
  line({ product_basic: { id: "F5", title: "[FICTIF] Fictif Phone 1 5G 256 Go", link: "https://example.test/f5", price: "289.00 GBP", condition: "new" },
    identifiers: { gtin: "2000000000059", brand: "Fictif" } }),
  line({ meta: { advertiser_id: 1, advertiser_name: "Marchand fictif" } }),
].join("\n");

function db() {
  const d = openDb(":memory:");
  d.exec(`INSERT INTO brands (id, name) VALUES ('fictif','Fictif');
    INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES
      ('fictif-phone-1-5g','fictif','Phone 1 5G','monde','confirme','x','x',0);
    INSERT INTO configs (id, model_id, storage_gb, ram_gb) VALUES ('fictif-phone-1-5g-128','fictif-phone-1-5g',128,8),
      ('fictif-phone-1-5g-256a','fictif-phone-1-5g',256,8), ('fictif-phone-1-5g-256b','fictif-phone-1-5g',256,12);
    INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES
      ('fictif-phone-1-5g','autonomy_h','40','mesure','test','https://eprel.ec.europa.eu/screen/product/smartphonestablets20231669/999001','x','officiel');`);
  return d;
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rapprochement-"));
const sourcesDir = (root: string) => { fs.mkdirSync(path.join(root, "data", "sources"), { recursive: true }); return root; };

describe("flux enrichi Awin (format Google, JSON Lines)", () => {
  const rows = parseFeed(JSONL);
  it("lit les sections, la capacité de product_detail, la RAM du libellé, l'EPREL, la devise et le marchand de la ligne meta", () => {
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ ean: "2000000000011", mpn: "FIC-P1-256-BL", brand: "Fictif", color: "Bleu", storageGb: 256, ramGb: 8, eprel: "999001",
      currency: "EUR", price: 299, shipping: 0, condition: "neuf", inStock: true, seller: "Marchand fictif", format: "google-jsonl" });
    expect(rows[1]).toMatchObject({ condition: null, storageGb: 128, ramGb: null });
  });
  it("refuse un flux interrompu (dernière ligne d'erreur)", () => {
    expect(() => parseFeed(`${JSONL.split("\n")[0]}\n{"error":500,"message":"Internal server error"}`)).toThrow(/interrompu/);
  });
  it("RAM du libellé", () => {
    expect(ramFromLabel("Phone 8GB+256GB")).toBe(8);
    expect(ramFromLabel("Phone 12 Go RAM 512 Go")).toBe(12);
    expect(ramFromLabel("Phone 256 Go")).toBeNull();
  });
});

describe("état absent : « neuf » seulement avec une règle vérifiée de l'annonceur et sans contradiction", () => {
  const [, noCond, refurbText] = parseFeed(JSONL);
  const rule = { etat_absent_vaut_neuf: true, source: "conditions fictives de test", verifie_le: "2026-12-03" };
  it("sans règle : en attente", () => expect(implicitNew(noCond, undefined).condition).toBeNull());
  it("règle incomplète (sans source ni date) : en attente", () => expect(implicitNew(noCond, { etat_absent_vaut_neuf: true }).condition).toBeNull());
  it("règle vérifiée : neuf", () => expect(implicitNew(noCond, rule).condition).toBe("neuf"));
  it("libellé « reconditionné » : jamais neuf", () => expect(implicitNew(refurbText, rule)).toMatchObject({ condition: null, reason: expect.stringMatching(/non neuf/) }));
  it("flux CSV : jamais neuf par défaut", () => expect(implicitNew({ ...noCond, format: "csv" }, rule).condition).toBeNull());
});

describe("propositions de rapprochement", () => {
  it("rien n'est publié avant validation ; la validation manuelle seule rattache l'EAN à la variante exacte", () => {
    const root = sourcesDir(tmp());
    process.env.FLUX_PROPOSITIONS_DIR = path.join(root, "propositions");
    try {
      const d = db();
      const rows = parseFeed(JSONL);
      const notes = { notes: [] as string[], setAside: [] as SetAside[] };
      expect(feedToOffers(d, "flux-fictif", rows, notes)).toHaveLength(0); // aucun identifiant connu : rien n'est importé
      const why = Object.fromEntries(notes.setAside.map((x) => [x.id, x.reason]));
      expect(why.F5).toMatch(/GBP/);
      recordProposals(d, "fictif", notes.setAside, root, "2026-12-03T00:00:00Z");
      const p = readProposals(root).proposals;
      // F1 : marque, libellé, capacité 256 Go et RAM 8 Go (indiquée, une des deux RAM connues), EPREL concordant.
      expect(p["gtin:2000000000011"]).toMatchObject({ status: "a_valider", candidate: { model_id: "fictif-phone-1-5g", storage_gb: 256, ram_gb: 8 } });
      expect(p["gtin:2000000000011"].evidence.join(" ")).toMatch(/EPREL 999001/);
      // F2 : 128 Go n'existe qu'en 8 Go de RAM → RAM déduite sans être exigée du flux.
      expect(p["gtin:2000000000028"]).toMatchObject({ status: "a_valider", candidate: { storage_gb: 128, ram_gb: 8 } });
      // F4 : 512 Go inconnu pour ce modèle → bloquée.
      expect(p["gtin:2000000000042"].status).toBe("incomplet");
      expect(p["gtin:2000000000042"].blockers.join(" ")).toMatch(/512 Go inconnue/);
      // Une proposition bloquée ne peut pas être validée.
      expect(decideProposal("gtin:2000000000042", "valider", root)).toMatchObject({ ok: false });

      expect(decideProposal("gtin:2000000000011", "valider", root, "2026-12-04T00:00:00Z")).toEqual({ ok: true });
      expect(readMatches(root).matches).toEqual([expect.objectContaining({ scheme: "gtin", value: "2000000000011", model_id: "fictif-phone-1-5g", storage_gb: 256, ram_gb: 8, color: "Bleu" })]);
      // Build suivant : la correspondance validée est chargée, la ligne est rattachée avec les contrôles habituels.
      importValidatedMatches(d, { notes: [] }, root);
      const offers = feedToOffers(d, "flux-fictif", rows, { notes: [] });
      expect(offers.map((o) => [o.id, o.modelId, o.storageGb, o.condition, o.color])).toEqual([["flux-fictif:F1", "fictif-phone-1-5g", 256, "neuf", "Bleu"]]);
    } finally {
      delete process.env.FLUX_PROPOSITIONS_DIR;
    }
  });

  it("RAM exigée quand la capacité existe en plusieurs RAM ; EPREL contradictoire bloquant ; décisions conservées", () => {
    const root = sourcesDir(tmp());
    process.env.FLUX_PROPOSITIONS_DIR = path.join(root, "propositions");
    try {
      const d = db();
      const noRam = { ...parseFeed(JSONL)[0], ramGb: null, ean: "2000000000066", id: "F6" };
      const wrongEprel = { ...parseFeed(JSONL)[0], eprel: "123", ean: "2000000000073", id: "F7" };
      d.exec(`INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES ('fictif-phone-2','fictif','Phone 2','monde','confirme','x','x',0);
        INSERT INTO specs (model_id, key, value, kind, source_name, source_url, checked_at, level) VALUES ('fictif-phone-2','autonomy_h','30','mesure','test','https://eprel.ec.europa.eu/screen/product/smartphonestablets20231669/123','x','officiel');`);
      const aside = (r: FeedRow): SetAside => ({ source: "flux-fictif", id: r.id, name: r.name, ean: r.ean, mpn: null, reason: "EAN ou référence fabricant inconnus du catalogue", row: { ...r, mpn: null } });
      recordProposals(d, "fictif", [aside(noRam), aside(wrongEprel)], root);
      const p = readProposals(root).proposals;
      expect(p["gtin:2000000000066"].blockers.join(" ")).toMatch(/RAM non indiquée.*8 et 12 Go/);
      expect(p["gtin:2000000000073"].blockers.join(" ")).toMatch(/divergent/);
      expect(decideProposal("gtin:2000000000066", "rejeter", root)).toEqual({ ok: true });
      recordProposals(d, "fictif", [aside(noRam)], root);
      expect(readProposals(root).proposals["gtin:2000000000066"]).toMatchObject({ status: "rejete", seen_count: 2 });
      expect(fs.existsSync(path.join(root, "data", "sources", "correspondances-flux.json"))).toBe(true);
      expect(readMatches(root).matches).toEqual([]);
    } finally {
      delete process.env.FLUX_PROPOSITIONS_DIR;
    }
  });
});
