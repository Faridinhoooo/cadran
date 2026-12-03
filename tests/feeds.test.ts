// Connecteur de flux marchands — données de test isolées (base en mémoire, CSV fictif au format Awin).
import { describe, expect, it } from "vitest";
import { configuredFeeds, feedToOffers, matchModel, parseCsv, saveFeedImages, setAsideCsv, storageFromLabel, toFeedRow, type FeedRow, type SetAside } from "../scripts/feeds";
import { mapIcecat, samsungMpnFromUrl } from "../scripts/icecat";
import { parseGoogleStorePage } from "../scripts/import";
import { openDb } from "../src/lib/db";

// Échantillon fictif au format Awin « Create-a-Feed » (colonnes réelles du format, valeurs inventées pour le test).
const CSV = `aw_deep_link,product_name,aw_product_id,merchant_name,search_price,delivery_cost,ean,mpn,in_stock,condition,brand_name,merchant_image_url
https://example.test/a17,"Samsung Galaxy A17 5G 4Go 128Go Bleu",1,Boutique A,219.99,,8806097640257,,1,new,Samsung,https://img.example.test/a17.jpg
https://example.test/rn17,"Xiaomi Redmi Note 17 5G 6 Go + 128 Go Noir",2,Boutique B,279.00,0.00,,,1,new,Xiaomi,
https://example.test/a17-256,"Samsung Galaxy A17 5G 256Go Bleu",3,Boutique A,249.00,0,8806097640257,,1,new,Samsung,
https://example.test/a17-mpn,"Samsung Galaxy A17 5G Noir",4,Boutique C,214.00,4.99,,SM-A176BZKAEUB,1,new,Samsung,http://img.example.test/a17.jpg
https://example.test/a17-div,"Samsung Galaxy A17 5G",5,Boutique C,214.00,0,8806097640257,SM-A176BZKBEUB,1,new,Samsung,
https://example.test/a17-cond,"Samsung Galaxy A17 5G 128Go",6,Boutique D,199,0,8806097640257,,1,,Samsung,
https://example.test/a17-refurb,"Samsung Galaxy A17 5G 128Go Reconditionné",7,Boutique E,159,0,8806097640257,,1,refurbished,Samsung,
https://example.test/occ,"Samsung Galaxy A17 5G 128Go",8,Boutique C,150,0,,,1,used,Samsung,
https://example.test/a17-dup,"Samsung Galaxy A17 5G 128Go",1,Boutique A,219.99,,8806097640257,,1,new,Samsung,
`;

function db() {
  const d = openDb(":memory:");
  d.exec(`INSERT INTO brands (id, name) VALUES ('samsung','Samsung'), ('redmi','Redmi');
    INSERT INTO models (id, brand_id, name, release_scope, fr_status, created_at, updated_at, is_test) VALUES
      ('samsung-galaxy-a17-5g','samsung','Galaxy A17 5G','monde','confirme','x','x',0),
      ('redmi-note-17','redmi','Redmi Note 17','monde','confirme','x','x',0),
      ('redmi-note-17-5g','redmi','Redmi Note 17 5G','monde','confirme','x','x',0);
    CREATE TABLE IF NOT EXISTS product_ids (scheme TEXT, value TEXT, model_id TEXT, storage_gb INTEGER, source TEXT, checked_at TEXT, PRIMARY KEY (scheme, value));
    INSERT INTO product_ids VALUES ('gtin','8806097640257','samsung-galaxy-a17-5g',128,'test','x'),
      ('mpn','SM-A176BZKAEUB','samsung-galaxy-a17-5g',128,'test','x'), ('mpn','SM-A176BZKBEUB','samsung-galaxy-a17-5g',256,'test','x');`);
  return d;
}

describe("Flux marchands", () => {
  const rows = parseCsv(CSV).map(toFeedRow).filter((r): r is FeedRow => r !== null);

  it("lit les colonnes Awin ; livraison vide = inconnue, 0,00 = gratuite ; état absent = inconnu", () => {
    expect(rows).toHaveLength(9);
    expect(rows[0]).toMatchObject({ price: 219.99, shipping: null, ean: "8806097640257", seller: "Boutique A", condition: "neuf", inStock: true, image: "https://img.example.test/a17.jpg" });
    expect(rows[1].shipping).toBe(0);
    expect(rows[3].mpn).toBe("SM-A176BZKAEUB");
    expect(rows[5].condition).toBeNull();
    expect(rows[6].condition).toBe("reconditionne");
    expect(rows[7].condition).toBe("occasion");
  });

  it("rattache seulement par EAN ou référence fabricant, en contrôlant capacité et état ; le reste est mis de côté", () => {
    const notes = { notes: [] as string[], setAside: [] as SetAside[] };
    const offers = feedToOffers(db(), "flux-test", rows, notes);
    expect(offers.map((o) => [o.id, o.modelId, o.storageGb, o.condition, o.price, o.shipping])).toEqual([
      ["flux-test:1", "samsung-galaxy-a17-5g", 128, "neuf", 219.99, null],
      ["flux-test:4", "samsung-galaxy-a17-5g", 128, "neuf", 214, 4.99],
      ["flux-test:7", "samsung-galaxy-a17-5g", 128, "reconditionne", 159, 0],
    ]);
    const why = Object.fromEntries(notes.setAside.map((x) => [x.id, x.reason]));
    expect(why["2"]).toBe("ni EAN ni référence fabricant"); // reconnu par son nom seulement : jamais importé
    expect(why["3"]).toMatch(/256 Go.*128 Go/); // un libellé 256 Go ne prend jamais l'EAN 128 Go
    expect(why["5"]).toMatch(/divergent/);
    expect(why["6"]).toMatch(/état/);
    expect(why["1"]).toMatch(/double/);
    expect(notes.notes[0]).toContain("3 offres rattachées par identifiant ; 5 mises de côté, 1 occasion");
    expect(setAsideCsv(notes.setAside).split(String.fromCharCode(10))[0]).toBe("source,id_produit,libelle,ean,reference,motif");
    // Seules les images https des lignes rattachées sont gardées.
    expect(offers.images).toEqual([{ modelId: "samsung-galaxy-a17-5g", url: "https://img.example.test/a17.jpg", pageUrl: "https://example.test/a17", seller: "Boutique A" }]);
  });

  it("un réimport ne crée aucun doublon (offres et images)", () => {
    const d = db();
    const offers = feedToOffers(d, "flux-test", rows, { notes: [] });
    const again = feedToOffers(d, "flux-test", rows, { notes: [] });
    expect(again.map((o) => o.id)).toEqual(offers.map((o) => o.id));
    saveFeedImages(d, "flux-test", offers.images, "2026-12-03T00:00:00Z");
    saveFeedImages(d, "flux-test", again.images, "2026-12-04T00:00:00Z");
    const media = d.prepare("SELECT url, source_url, provider, license, quality, checked_at FROM media").all();
    expect(media).toEqual([{ url: "https://img.example.test/a17.jpg", source_url: "https://example.test/a17", provider: "Flux flux-test", license: "Image fournie par le marchand dans le flux d'affiliation flux-test", quality: "marchand", checked_at: "2026-12-04T00:00:00Z" }]);
  });

  it("le nom le plus précis gagne, un suffixe non référencé bloque le rattachement", () => {
    const models = [
      { id: "a", name: "Redmi Note 17", brand: "Redmi" },
      { id: "b", name: "Redmi Note 17 5G", brand: "Redmi" },
    ];
    expect(matchModel("Xiaomi Redmi Note 17 5G 128Go", "Xiaomi", models)?.id).toBe("b");
    expect(matchModel("Redmi Note 17 Pro 5G", null, models)).toBeNull();
    expect(storageFromLabel("8Go RAM 256Go")).toBe(256);
    expect(storageFromLabel("128 Go / 256 Go")).toBeNull();
  });

  it("configuration privée : plusieurs flux nommés", () => {
    expect(configuredFeeds("awin|https://x.test/a.gz;kelkoo|https://y.test/b.csv")).toEqual([
      { name: "awin", url: "https://x.test/a.gz" },
      { name: "kelkoo", url: "https://y.test/b.csv" },
    ]);
    expect(configuredFeeds("")).toEqual([]);
  });
});

describe("Open Icecat et Google Store", () => {
  it("extrait le code fabricant Samsung des deux formes d'adresse", () => {
    expect(samsungMpnFromUrl("https://www.samsung.com/fr/smartphones/galaxy-a/galaxy-a17-5g-blue-128gb-sm-a176bzbaeub/")).toBe("SM-A176BZBAEUB");
    expect(samsungMpnFromUrl("https://www.samsung.com/fr/smartphones/galaxy-s25/buy/?modelCode=SM-S931BDBDEUB")).toBe("SM-S931BDBDEUB");
  });
  it("convertit une fiche Icecat (identifiants de caractéristiques)", () => {
    const f = (ID: number, v: string, name = "x") => ({ Feature: { ID, Name: { Value: name } }, PresentationValue: v });
    const m = mapIcecat({
      GeneralInfo: { IcecatId: 1, Brand: "Samsung", BrandPartCode: "SM-A176BZBAEUB", GTIN: ["8806097640257"], Title: "t" },
      Image: { Pic500x500: "https://images.icecat.biz/x.jpg" },
      FeaturesGroups: [{ Features: [f(944, '17 cm (6.7")'), f(909, "5000 mAh"), f(94, "192 g"), f(1649, "77,9 mm"), f(8730, "128 Go"), f(45537, "31 August 2031"), f(7900, "IP54")] }],
    });
    expect(m.specs).toMatchObject({ screen_in: 6.7, battery_mah: 5000, weight_g: 192, width_mm: 77.9, ip: "IP54" });
    expect(m).toMatchObject({ storageGb: 128, securityEnd: "2031-08-31", gtins: ["8806097640257"] });
    // « Zoom 2x qualité optique » (recadrage du 50 Mpx répété en 3e caméra) : pas un téléobjectif.
    const cam = (a: string, b: string, c: string, zoom: string) => mapIcecat({
      GeneralInfo: { IcecatId: 2, Brand: "Samsung", BrandPartCode: "SM-F741B", GTIN: [], Title: "t" },
      FeaturesGroups: [{ Features: [f(12435, a), f(27588, b), f(35935, c), f(1, zoom, "Zoom optique")] }],
    }).specs;
    expect(cam("50 MP", "12 MP", "50 MP", "2x")).toMatchObject({ optical_zoom: 1, cameras: "50 Mpx + 12 Mpx" });
    // Vrai téléobjectif 2x (Z Fold3 : trois capteurs 12 Mpx) et téléobjectif 3x : inchangés.
    expect(cam("12 MP", "12 MP", "12 MP", "2x")).toMatchObject({ optical_zoom: 2, cameras: "12 Mpx + 12 Mpx + 12 Mpx" });
    expect(cam("50 MP", "10 MP", "12 MP", "3x")).toMatchObject({ optical_zoom: 3 });
  });
  it("Google Store : prix « à partir de » seulement si la page est celle du modèle", () => {
    const html = `<title>Pixel 9a - Google Store</title><div data-test="price">À partir de 399 €</div> Livraison standard gratuite`;
    expect(parseGoogleStorePage(html, "Pixel 9a")).toEqual({ price: 399, freeShipping: true });
    expect(parseGoogleStorePage(html, "Pixel 10a")).toBeNull();
  });
});
