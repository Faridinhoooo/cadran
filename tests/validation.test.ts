import { describe, expect, it } from "vitest";
import { budgetOf, eprelSecurityLowerBound, evaluate, photoMatchesName, type ModelFacts, type SpecFact } from "../src/lib/validation";

const off = (value: unknown): SpecFact => ({ value, level: "officiel", source_name: "Fiche constructeur", source_url: "https://exemple.fr" });
const edi = (value: unknown): SpecFact => ({ ...off(value), level: "editorial" });
const TODAY = "2026-12-03";

const complete = (): ModelFacts => ({
  id: "x-1", name: "Phone X1", brand_id: "x", brand_name: "Marque",
  release_date: "2026-03-01", release_level: "officiel", release_source: "Communiqué",
  audit: { decision: "publiée", reason: null, net5g: "oui", fr_kind: "boutique officielle", fr_url: "https://exemple.fr/fr" },
  officialName: null,
  specs: { chip: off("Puce A"), chip_score: off(70), screen_in: off(6.3), battery_mah: off(5000), cameras: off("50 Mpx"), weight_g: off(180), five_g: off(true), ram_gb: off(8) },
  configs: [{ storage_gb: 128, ram_gb: 8 }, { storage_gb: 256, ram_gb: 8 }],
  storageTraced: true,
  support: { level: "officiel", upgrade_commitment: "5 versions", upgrade_count: 5, upgrade_end: null, security_years: 6, security_end: "2032-03-01", source_name: "Page officielle", source_url: "https://exemple.fr/maj", policy_url: null, checked_at: TODAY },
  media: [{ url: "https://img/x1.jpg", source_url: "https://icecat/x1", provider: "Icecat", quality: "detoure" }],
  offers: [],
});

describe("statut éditorial", () => {
  it("une fiche complète n'est publiée qu'après validation manuelle, même sans prix", () => {
    const e = evaluate(complete(), undefined, TODAY);
    expect(e.status).toBe("PENDING");
    expect(e.issues.map((i) => i.code)).toEqual(["validation"]);
    const v = evaluate(complete(), { validated_at: "2026-12-03" }, TODAY);
    expect(v.status).toBe("PUBLISHED");
    expect(v.commercial).toBe("aucune_offre");
    expect(v.price).toBeNull();
  });

  it("une donnée présente mais éditoriale n'est pas vérifiée ; une donnée absente est manquante", () => {
    const m = complete();
    m.specs.cameras = edi("50 Mpx");
    delete (m.specs as Record<string, SpecFact>).battery_mah;
    const e = evaluate(m, { validated_at: "x" }, TODAY);
    expect(e.status).toBe("PENDING");
    expect(e.issues.find((i) => i.code === "spec_cameras")?.nature).toBe("non_verifie");
    expect(e.issues.find((i) => i.code === "spec_battery_mah")?.nature).toBe("manquant");
  });

  it("une contradiction met la fiche en révision", () => {
    const m = complete();
    m.specs.ram_gb = off(12);
    const e = evaluate(m, { validated_at: "x" }, TODAY);
    expect(e.status).toBe("REVIEW");
    expect(e.issues[0]).toMatchObject({ code: "ram_contradiction", nature: "incorrect" });
  });

  it("moins de 24 mois de correctifs documentés : rejetée ; échéance communautaire : non vérifiée", () => {
    const m = complete();
    m.support!.security_end = "2027-06-01";
    expect(evaluate(m, { validated_at: "x" }, TODAY).status).toBe("REJECTED");
    const c = complete();
    c.support!.level = "communautaire";
    const e = evaluate(c, undefined, TODAY);
    expect(e.status).toBe("PENDING");
    expect(e.issues.find((i) => i.code === "securite")?.nature).toBe("non_verifie");
    expect(e.issues.find((i) => i.code === "maj_os")?.nature).toBe("non_verifie");
  });

  it("distingue mises à jour système et correctifs de sécurité", () => {
    const m = complete();
    m.support = { ...m.support!, upgrade_commitment: null, upgrade_count: null };
    const e = evaluate(m, undefined, TODAY);
    expect(e.issues.some((i) => i.category === "maj_os")).toBe(true);
    expect(e.issues.some((i) => i.category === "securite")).toBe(false);
    expect(e.securityPolicy).toMatch(/2032-03-01/);
  });

  it("photo : illustration = manquante, photo libre non contrôlée = non vérifiée, photo signalée incorrecte = écartée (manquante)", () => {
    const none = complete(); none.media = [];
    expect(evaluate(none, undefined, TODAY).issues.find((i) => i.category === "photo")?.nature).toBe("manquant");
    const free = complete();
    free.media = [{ url: "u", source_url: "https://commons.wikimedia.org/wiki/File:Phone_X1_dos.jpg", provider: "Wikimedia Commons", quality: "photo" }];
    expect(evaluate(free, undefined, TODAY).issues.find((i) => i.category === "photo")?.nature).toBe("non_verifie");
    expect(evaluate(free, { photos: { u: "ok" } }, TODAY).issues.some((i) => i.category === "photo")).toBe(false);
    const rejected = evaluate(free, { photos: { u: "incorrecte" } }, TODAY);
    expect([rejected.status, rejected.issues.find((i) => i.category === "photo")?.nature]).toEqual(["PENDING", "manquant"]);
  });

  it("le nom de fichier d'une photo d'un modèle voisin est suspect", () => {
    expect(photoMatchesName("https://commons.wikimedia.org/wiki/File:Google_Pixel_10_Pro_dos.jpg", "Pixel 10 Pro", "Google")).toBe(true);
    expect(photoMatchesName("https://commons.wikimedia.org/wiki/File:Google_Pixel_10_Pro_dos.jpg", "Pixel 10", "Google")).toBe(false);
    expect(photoMatchesName("https://commons.wikimedia.org/wiki/File:Pixel_9_face.jpg", "Pixel 10", "Google")).toBe(false);
  });

  it("disponibilité commerciale séparée : prix vérifié, obsolète ou absent", () => {
    const m = complete();
    m.offers = [{ condition: "neuf", total: 449, reliable: false, available: true, stock: "en_stock", checked_at: "2026-11-01", variant_check: null, seller: "S" }];
    const e = evaluate(m, { validated_at: "x" }, TODAY);
    expect(e.status).toBe("PUBLISHED");
    expect(e.commercial).toBe("prix_obsolete");
    expect(e.price).toEqual({ amount: 449, verified: false });
    expect(budgetOf(449)).toBe("400 à 600 €");
    expect(budgetOf(null)).toBe("Prix inconnu");
  });

  it("une fiche écartée par l'audit (4G) est rejetée", () => {
    const m = complete();
    m.audit = { ...m.audit!, decision: "4G uniquement", net5g: "non" };
    expect(evaluate(m, { validated_at: "x" }, TODAY).status).toBe("REJECTED");
  });
});

describe("déclaration EPREL", () => {
  it("une durée EPREL donne une borne légale datée (20 juin 2025 + N ans) qui compte pour les 24 mois", () => {
    const m = complete();
    m.support = { ...m.support!, level: "absence_verifiee", security_end: null, upgrade_count: null, upgrade_commitment: null };
    m.specs.eu_update_years = off(5);
    const e = evaluate(m, { validated_at: "x" }, TODAY);
    expect(e.issues.some((i) => i.category === "securite" || i.category === "support24")).toBe(false);
    expect(e.issues.some((i) => i.category === "maj_os")).toBe(false);
    expect(e.securityPolicy).toMatch(/Au moins jusqu'au 2030-06-20/);
    expect(e.monthsLeft).toBeGreaterThanOrEqual(24);
  });
  it("une échéance officielle datée reste prioritaire sur la borne EPREL", () => {
    const m = complete();
    m.specs.eu_update_years = off(5);
    const e = evaluate(m, { validated_at: "x" }, TODAY);
    expect(e.securityPolicy).not.toMatch(/borne légale/);
  });
  it("calcule la borne à partir du 20 juin 2025", () => {
    expect(eprelSecurityLowerBound(5)).toBe("2030-06-20");
    expect(eprelSecurityLowerBound(7)).toBe("2032-06-20");
  });
});

describe("RAM des iPhone", () => {
  it("la mémoire vive n'est pas exigée pour Apple, qui ne la publie pas", () => {
    const m = complete();
    m.brand_id = "apple";
    delete m.specs.ram_gb;
    m.configs = m.configs.map((c) => ({ ...c, ram_gb: null }));
    expect(evaluate(m, { validated_at: "x" }, TODAY).issues.some((i) => i.code === "spec_ram_gb")).toBe(false);
  });
  it("elle reste exigée pour les autres marques", () => {
    const m = complete();
    delete m.specs.ram_gb;
    m.configs = m.configs.map((c) => ({ ...c, ram_gb: null }));
    expect(evaluate(m, { validated_at: "x" }, TODAY).issues.some((i) => i.code === "spec_ram_gb")).toBe(true);
  });
});

describe("sources exclues", () => {
  it("une date tirée d'une source exclue met la fiche en révision", () => {
    const m = complete();
    m.release_source = "Année de sortie indiquée par https://www.frandroid.com/produits/x";
    const e = evaluate(m, { validated_at: "x" }, TODAY);
    expect(e.status).toBe("REVIEW");
    expect(e.issues.some((i) => i.code === "source_exclue")).toBe(true);
  });
});

describe("RAM par variante", () => {
  it("une RAM relevée sur une offre de la même capacité n'est pas une contradiction (8 + 256 et 12 + 256)", () => {
    const m = complete();
    m.configs = [{ storage_gb: 256, ram_gb: 12 }];
    m.offers = [{ condition: "neuf", total: 299, reliable: true, available: true, stock: "en_stock", checked_at: TODAY, variant_check: null, seller: "Xiaomi", ram_gb: 8 }];
    expect(evaluate(m, { validated_at: "x" }, TODAY).issues.some((i) => i.code === "ram_contradiction")).toBe(false);
    m.offers = [];
    expect(evaluate(m, { validated_at: "x" }, TODAY).issues.some((i) => i.code === "ram_contradiction")).toBe(true);
  });
});
