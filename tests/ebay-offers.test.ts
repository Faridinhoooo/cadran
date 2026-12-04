// eBay : offres neuves et reconditionnées de vendeurs professionnels, rattachées par identifiant fabricant ;
// conformité « suppression de compte » ; registre des sources indépendant du moteur.
import fs from "node:fs";
import path from "node:path";
import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { codeCandidates, conditionOf, matchIdentity, offerFromItem, type ConfigIdentity, type EbayItemDetail } from "../scripts/ebay-offers";
import { challengeReply, challengeResponse, deletionConfig, notificationStatus, pemFromEbayKey, validEndpoint } from "../src/lib/ebay-deletion";
import { ebayConfigured } from "../scripts/ebay";
import { isAffiliated, offerSource } from "../src/lib/offer-sources";

const cfg: ConfigIdentity = {
  modelId: "samsung-galaxy-s25", brandName: "Samsung", modelName: "Galaxy S25", storageGb: 256,
  gtins: new Set(["8806095000001"]), mpns: new Set(["SM-S931BZKGEUB"]), codes: new Set(["SMS931B"]),
};
const item = (o: Partial<EbayItemDetail> = {}): EbayItemDetail => ({
  itemId: "v1|123|0", legacyItemId: "123", title: "Samsung Galaxy S25 256Go Noir Neuf", price: { value: "699.00", currency: "EUR" },
  conditionId: "1000", seller: { sellerAccountType: "BUSINESS" }, itemLocation: { country: "FR" }, buyingOptions: ["FIXED_PRICE"],
  gtin: "8806095000001", shippingOptions: [{ shippingCost: { value: "0.00", currency: "EUR" } }],
  estimatedAvailabilities: [{ estimatedAvailabilityStatus: "IN_STOCK" }], itemWebUrl: "https://www.ebay.fr/itm/123", ...o,
});

describe("rattachement par identifiant fabricant", () => {
  it("EAN de la capacité exacte", () => expect(matchIdentity(item(), cfg)).toEqual({ by: "gtin", value: "8806095000001" }));
  it("référence fabricant complète", () => expect(matchIdentity(item({ gtin: undefined, mpn: "sm-s931bzkgeub" }), cfg)).toEqual({ by: "mpn", value: "SM-S931BZKGEUB" }));
  it("code réglementaire + capacité confirmée par l'annonce", () => {
    const it2 = item({ gtin: undefined, localizedAspects: [{ name: "Numéro de modèle", value: "SM-S931B/DS" }, { name: "Capacité de stockage", value: "256 Go" }] });
    expect(matchIdentity(it2, cfg)).toEqual({ by: "code", value: "SMS931B" });
  });
  it("code réglementaire sans capacité confirmée : non rattaché", () => {
    expect(matchIdentity(item({ gtin: undefined, title: "Samsung Galaxy S25 SM-S931B" }), cfg)).toBeNull();
  });
  it("variante régionale (code américain SM-S931U) : non rattachée", () => {
    expect(matchIdentity(item({ gtin: undefined, title: "Samsung Galaxy S25 SM-S931U 256Go" }), cfg)).toBeNull();
  });
  it("capacité contradictoire : rejetée même avec un EAN connu", () => {
    expect(matchIdentity(item({ title: "Samsung Galaxy S25 512Go" }), cfg)).toBeNull();
  });
  it("titre seul, sans identifiant : non rattaché", () => {
    expect(matchIdentity(item({ gtin: undefined }), cfg)).toBeNull();
  });
  it("iPhone : identifiant européen EPREL + capacité ; numéro américain écarté", () => {
    const iphone: ConfigIdentity = { modelId: "apple-iphone-16", brandName: "Apple", modelName: "iPhone 16", storageGb: 128, gtins: new Set(), mpns: new Set(), codes: new Set(["A3287"]) };
    const eu = item({ gtin: undefined, title: "Apple iPhone 16 128 Go Noir", localizedAspects: [{ name: "Numéro de modèle", value: "A3287" }] });
    expect(matchIdentity(eu, iphone)).toEqual({ by: "code", value: "A3287" });
    expect(matchIdentity({ ...eu, localizedAspects: [{ name: "Numéro de modèle", value: "A3081" }] }, iphone)).toBeNull();
  });
  it("code de base Samsung tiré d'une référence complète", () => expect(codeCandidates("SM-A576BZKAEUB")).toContain("SMA576B"));
});

describe("annonce → offre", () => {
  it("neuf, vendeur professionnel, livraison gratuite annoncée", () => {
    expect(offerFromItem(item(), cfg)).toMatchObject({
      id: "ebay-fr:123", modelId: "samsung-galaxy-s25", storageGb: 256, condition: "neuf", price: 699, shipping: 0, shippingStatus: "gratuite_annoncee",
      stock: "en_stock", seller: "Vendeur professionnel (eBay)", platform: "eBay", mandatoryFees: null, source: "ebay-fr", variantLabel: "EAN 8806095000001",
    });
  });
  it("reconditionné : grade repris de l'état eBay", () => {
    expect(offerFromItem(item({ conditionId: "2020" }), cfg)).toMatchObject({ condition: "reconditionne", grade: "Reconditionné — très bon état" });
  });
  it("vendeur particulier ou type inconnu : jamais une offre", () => {
    expect(offerFromItem(item({ seller: { sellerAccountType: "INDIVIDUAL" } }), cfg)).toEqual({ reason: "vendeur particulier" });
    expect(offerFromItem(item({ seller: {} }), cfg)).toEqual({ reason: "type de vendeur inconnu" });
  });
  it("occasion, neuf autre, pièces : jamais une offre", () => {
    for (const c of ["3000", "1500", "7000"]) expect(conditionOf(c)).toBeNull();
    expect(offerFromItem(item({ conditionId: "3000" }), cfg)).toHaveProperty("reason");
  });
  it("livraison non chiffrée : inconnue, jamais 0", () => {
    expect(offerFromItem(item({ shippingOptions: [{ shippingCostType: "CALCULATED" }] }), cfg)).toMatchObject({ shipping: null, shippingStatus: "inconnue" });
  });
  it("hors de France, pays inconnu, autre devise : écartées", () => {
    expect(offerFromItem(item({ itemLocation: { country: "DE" } }), cfg)).toHaveProperty("reason", "objet hors de France");
    expect(offerFromItem(item({ itemLocation: {} }), cfg)).toHaveProperty("reason", "pays de l'objet inconnu");
    expect(offerFromItem(item({ price: { value: "699", currency: "GBP" } }), cfg)).toHaveProperty("reason");
  });
  it("annonce de pièce ou accessoire : écartée", () => {
    expect(offerFromItem(item({ title: "Coque Samsung Galaxy S25 256Go" }), cfg)).toHaveProperty("reason");
  });
  it("lien d'affiliation utilisé s'il est fourni", () => {
    expect(offerFromItem(item({ itemAffiliateWebUrl: "https://www.ebay.fr/itm/123?campid=1" }), cfg)).toMatchObject({ url: "https://www.ebay.fr/itm/123?campid=1" });
  });
});

describe("conformité eBay : suppression de compte", () => {
  const env = { EBAY_VERIFICATION_TOKEN: "a".repeat(40), EBAY_DELETION_ENDPOINT: "https://pickjust.fr/api/ebay/suppression-compte" };
  it("réponse au défi : SHA-256 hexadécimal de code + jeton + adresse, dans cet ordre", () => {
    const expected = createHash("sha256").update("abc" + env.EBAY_VERIFICATION_TOKEN + env.EBAY_DELETION_ENDPOINT).digest("hex");
    expect(challengeResponse("abc", env.EBAY_VERIFICATION_TOKEN, env.EBAY_DELETION_ENDPOINT)).toBe(expected);
  });
  it("configuration : jeton 32 à 80 caractères autorisés, adresse HTTPS publique", () => {
    expect(deletionConfig(env)).not.toBeNull();
    expect(deletionConfig({ ...env, EBAY_VERIFICATION_TOKEN: "court" })).toBeNull();
    expect(deletionConfig({ ...env, EBAY_VERIFICATION_TOKEN: "a".repeat(39) + "!" })).toBeNull();
    expect(validEndpoint("http://pickjust.fr/x")).toBe(false);
    expect(validEndpoint("https://localhost/x")).toBe(false);
  });
  it("validation d'adresse : défi, code manquant, absence de configuration", () => {
    const url = "https://pickjust.fr/api/ebay/suppression-compte";
    expect(challengeReply(`${url}?challenge_code=xyz`, env)).toEqual({ status: 200, body: { challengeResponse: challengeResponse("xyz", env.EBAY_VERIFICATION_TOKEN, env.EBAY_DELETION_ENDPOINT) } });
    expect(challengeReply(url, env).status).toBe(400);
    expect(challengeReply(`${url}?challenge_code=xyz`, {}).status).toBe(503);
  });
  it("route : notification vérifiée puis acquittée, jamais journalisée", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src", "app", "api", "ebay", "suppression-compte", "route.ts"), "utf8");
    expect(src).toContain("notificationStatus(await req.text(), req.headers.get(\"x-ebay-signature\"))");
    expect(src).not.toMatch(/console\./);
  });
});

describe("signature X-EBAY-SIGNATURE", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const body = '{"metadata":{"topic":"MARKETPLACE_ACCOUNT_DELETION"},"notification":{"data":{"username":"x"}}}';
  const header = (data: string, kid = "k1") => Buffer.from(JSON.stringify({ alg: "ECDSA", kid, signature: createSign("sha1").update(data).sign(privateKey, "base64"), digest: "SHA1" })).toString("base64");
  const key = async (kid: string) => (kid === "k1" ? pem : null);
  it("signature valide : acquittée (204)", async () => expect(await notificationStatus(body, header(body), key)).toBe(204));
  it("corps modifié ou signature absente : refusée (412)", async () => {
    expect(await notificationStatus(body.replace('"x"', '"y"'), header(body), key)).toBe(412);
    expect(await notificationStatus(body, null, key)).toBe(412);
    expect(await notificationStatus(body, "pas-du-base64-json", key)).toBe(412);
  });
  it("clé publique indisponible : acquittée sans traitement", async () => expect(await notificationStatus(body, header(body, "inconnue"), key)).toBe(204));
  it("clé au format eBay (sans retours à la ligne) convertie en PEM", () => {
    const flat = pem.replace(/\n/g, "");
    expect(pemFromEbayKey(flat).trim()).toBe(pem.trim());
  });
});

describe("import eBay désactivé tant que l'interrupteur n'est pas posé", () => {
  it("clés seules : import désactivé", () => {
    expect(ebayConfigured({ EBAY_CLIENT_ID: "a", EBAY_CLIENT_SECRET: "b" })).toBe(false);
    expect(ebayConfigured({ EBAY_CLIENT_ID: "a", EBAY_CLIENT_SECRET: "b", EBAY_IMPORT_ACTIVE: "1" })).toBe(true);
  });
});

describe("sources d'offres et recommandations non rémunérées", () => {
  it("réseau déduit de la source, lien rémunéré seulement si le paramètre est configuré", () => {
    expect(offerSource("ebay-fr").network).toBe("ebay_partner_network");
    expect(offerSource("kwanko-fnac").network).toBe("kwanko");
    expect(offerSource("samsung-fr").kind).toBe("boutique_officielle");
    expect(isAffiliated("ebay-fr", {})).toBe(false);
    expect(isAffiliated("ebay-fr", { EBAY_CAMPAIGN_ID: "5338" })).toBe(true);
    expect(isAffiliated("samsung-fr", { EBAY_CAMPAIGN_ID: "5338" })).toBe(false);
  });
  it("le moteur ne lit jamais le réseau, l'affiliation ni une commission", () => {
    for (const f of ["engine.ts", "explain.ts"]) {
      const src = fs.readFileSync(path.join(process.cwd(), "src", "lib", f), "utf8");
      expect(src, f).not.toMatch(/offer-sources|affiliat|commission|network|réseau d'affiliation/i);
    }
  });
});
