/**
 * Offres eBay neuves et reconditionnées de vendeurs professionnels — API officielle « Browse » (marché EBAY_FR).
 *
 * Une annonce ne devient une offre que si TOUT est établi (une donnée inconnue ne valide jamais une condition) :
 *  1. vendeur professionnel (seller.sellerAccountType = BUSINESS) : garantie légale et droit de rétractation ;
 *  2. état neuf (1000) ou reconditionné (2000, 2010, 2020, 2030, 2500) ; « neuf autre », défauts et pièces écartés ;
 *  3. variante identifiée par un identifiant fabricant, jamais par le seul titre :
 *     - EAN/GTIN ou référence fabricant (MPN) de la capacité exacte (table product_ids, Open Icecat) ; ou
 *     - code réglementaire du modèle (SM-S931B, CPH2781, GK2MP, 26077PC53G…) ET capacité confirmée par l'annonce.
 *     Un code d'une autre région (SM-S931U américain…) est un autre code : la variante régionale est écartée ;
 *  4. prix en euros, annonce à prix fixe, objet situé en France.
 * L'occasion entre particuliers reste une cote du marché (scripts/ebay.ts), jamais une offre.
 * Aucun identifiant de compte eBay n'est conservé (vendeur affiché : « Vendeur professionnel (eBay) »).
 *
 * Champs de réponse lus de façon défensive : un champ absent écarte l'annonce avec son motif (compté dans le journal).
 */
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { OfferInput } from "./import";
import { EXCLUDE_TITLE, titleMatchesModel, token } from "./ebay";
import { codeKey } from "./eprel";
import { storageFromLabel } from "./feeds";

export interface EbayAspect { name: string; value: string }
export interface EbayItemDetail {
  itemId: string;
  legacyItemId?: string;
  title: string;
  price?: { value: string; currency: string };
  conditionId?: string;
  condition?: string;
  gtin?: string;
  mpn?: string;
  localizedAspects?: EbayAspect[];
  seller?: { sellerAccountType?: string; feedbackPercentage?: string; feedbackScore?: number };
  itemLocation?: { country?: string };
  buyingOptions?: string[];
  shippingOptions?: { shippingCostType?: string; shippingCost?: { value: string; currency: string } }[];
  estimatedAvailabilities?: { estimatedAvailabilityStatus?: string }[];
  returnTerms?: { returnsAccepted?: boolean; returnPeriod?: { value: number; unit: string } };
  itemWebUrl?: string;
  itemAffiliateWebUrl?: string;
}

/** Identité d'une configuration du catalogue (capacité précise). */
export interface ConfigIdentity {
  modelId: string;
  brandName: string;
  modelName: string;
  storageGb: number;
  gtins: Set<string>;
  mpns: Set<string>;
  /** Codes réglementaires du modèle, normalisés par codeKey. */
  codes: Set<string>;
}

export const REFURB_GRADES: Record<string, string> = {
  "2000": "Reconditionné certifié", "2010": "Reconditionné — excellent état", "2020": "Reconditionné — très bon état",
  "2030": "Reconditionné — bon état", "2500": "Reconditionné par le vendeur",
};
export const OFFER_CONDITION_IDS = ["1000", ...Object.keys(REFURB_GRADES)];

export function conditionOf(id: string | undefined): "neuf" | "reconditionne" | null {
  if (id === "1000") return "neuf";
  return id && id in REFURB_GRADES ? "reconditionne" : null;
}

const digits = (s: string) => s.replace(/\D/g, "");
/** Codes candidats lus dans un texte : codes normalisés, et code de base Samsung (SM-A576BZKAEUB → SMA576B). */
export function codeCandidates(text: string): Set<string> {
  const out = new Set<string>();
  for (const t of text.split(/[\s,;()]+/).filter(Boolean)) {
    const k = codeKey(t);
    if (k.length < 4) continue;
    out.add(k);
    const sm = k.match(/^SM[A-Z]\d{3}[A-Z]/);
    if (sm) out.add(sm[0]);
  }
  return out;
}

const aspect = (it: EbayItemDetail, re: RegExp) => it.localizedAspects?.find((a) => re.test(a.name))?.value ?? null;

/** Capacité annoncée : caractéristique « Capacité de stockage », sinon titre ; null si absente ou ambiguë. */
export function listedStorage(it: EbayItemDetail): number | null {
  const a = aspect(it, /capacit[ée] de stockage|storage capacity/i);
  return (a ? storageFromLabel(a) : null) ?? storageFromLabel(it.title);
}

/** Comment l'annonce est rattachée à la configuration, ou null (non rattachable sans doute possible). */
export function matchIdentity(it: EbayItemDetail, cfg: ConfigIdentity): { by: "gtin" | "mpn" | "code"; value: string } | null {
  const storage = listedStorage(it);
  if (storage !== null && storage !== cfg.storageGb) return null; // capacité contradictoire
  const gtins = [it.gtin, aspect(it, /^(ean|gtin|upc)$/i)].filter(Boolean).flatMap((g) => g!.split(/[,\s]+/)).map(digits).filter((g) => g.length >= 8);
  const g = gtins.find((x) => cfg.gtins.has(x) || cfg.gtins.has(x.padStart(13, "0")));
  if (g) return { by: "gtin", value: g };
  const mpnTexts = [it.mpn, aspect(it, /num[ée]ro de pi[eè]ce fabricant|^mpn$/i)].filter(Boolean) as string[];
  const m = mpnTexts.map((x) => x.trim().toUpperCase()).find((x) => cfg.mpns.has(x));
  if (m) return { by: "mpn", value: m };
  // Code réglementaire : capacité obligatoirement confirmée par l'annonce.
  if (storage !== cfg.storageGb) return null;
  const texts = [...mpnTexts, aspect(it, /mod[eè]le|num[ée]ro de mod[eè]le|model number/i), it.title].filter(Boolean) as string[];
  for (const t of texts) for (const c of codeCandidates(t)) if (cfg.codes.has(c)) return { by: "code", value: c };
  return null;
}

/** Annonce détaillée → offre, ou motif d'exclusion. */
export function offerFromItem(it: EbayItemDetail, cfg: ConfigIdentity): OfferInput | { reason: string } {
  const condition = conditionOf(it.conditionId);
  if (!condition) return { reason: "état non retenu (ni neuf ni reconditionné)" };
  if (it.seller?.sellerAccountType !== "BUSINESS") return { reason: it.seller?.sellerAccountType ? "vendeur particulier" : "type de vendeur inconnu" };
  if (it.price?.currency !== "EUR" || !Number(it.price.value)) return { reason: "prix absent ou hors euros" };
  if (it.itemLocation?.country && it.itemLocation.country !== "FR") return { reason: "objet hors de France" };
  if (!it.itemLocation?.country) return { reason: "pays de l'objet inconnu" };
  if (it.buyingOptions && !it.buyingOptions.includes("FIXED_PRICE")) return { reason: "pas de prix fixe" };
  for (const [re, why] of EXCLUDE_TITLE) if (re.test(it.title)) return { reason: why };
  if (!titleMatchesModel(it.title, cfg.modelName) && !matchIdentity(it, cfg)) return { reason: "autre modèle" };
  const id = matchIdentity(it, cfg);
  if (!id) return { reason: "variante non identifiée par un identifiant fabricant" };
  const url = it.itemAffiliateWebUrl ?? it.itemWebUrl;
  if (!url) return { reason: "adresse absente" };
  // Livraison : coût annoncé le plus bas parmi les options chiffrées ; inconnu sinon (jamais 0 par défaut).
  const costs = (it.shippingOptions ?? []).map((s) => (s.shippingCost?.currency === "EUR" ? Number(s.shippingCost.value) : NaN)).filter((n) => Number.isFinite(n));
  const shipping = costs.length ? Math.min(...costs) : null;
  const avail = it.estimatedAvailabilities?.[0]?.estimatedAvailabilityStatus;
  const ret = it.returnTerms;
  return {
    id: `ebay-fr:${it.legacyItemId ?? it.itemId}`, modelId: cfg.modelId, storageGb: cfg.storageGb, capacityStatus: "confirmee", condition,
    seller: "Vendeur professionnel (eBay)", platform: "eBay", price: Number(it.price.value),
    shipping, shippingStatus: shipping === null ? "inconnue" : shipping === 0 ? "gratuite_annoncee" : "payante", shippingNote: null,
    mandatoryFees: null, stock: avail === "IN_STOCK" ? "en_stock" : avail === "OUT_OF_STOCK" ? "rupture" : "inconnu",
    color: aspect(it, /^couleur$/i), grade: condition === "reconditionne" ? REFURB_GRADES[it.conditionId!] : null, batteryNote: null, warranty: null,
    returnsPolicy: ret?.returnsAccepted === true && ret.returnPeriod ? `Retours acceptés sous ${ret.returnPeriod.value} ${ret.returnPeriod.unit === "DAY" ? "jours" : ret.returnPeriod.unit.toLowerCase()}` : ret?.returnsAccepted === false ? "Retours non acceptés" : null,
    url, source: "ebay-fr", currency: "EUR",
    variantLabel: `${id.by === "gtin" ? "EAN" : id.by === "mpn" ? "Référence" : "Code"} ${id.value}`,
  };
}

// ───────────── Identités du catalogue ─────────────

/** Configurations rattachables : identifiant de capacité (EAN, MPN) ou code réglementaire du modèle. */
export function configIdentities(db: DatabaseSync, root = process.cwd()): ConfigIdentity[] {
  const ids = db.prepare("SELECT scheme, value, model_id, storage_gb FROM product_ids").all() as { scheme: string; value: string; model_id: string; storage_gb: number | null }[];
  const codes = new Map<string, Set<string>>();
  const addCode = (model: string, c: string) => { for (const k of codeCandidates(c)) if (/\d/.test(k) && /[A-Z]/.test(k)) codes.set(model, (codes.get(model) ?? new Set()).add(k)); };
  for (const r of ids) if (r.scheme === "regulatory" || r.scheme === "mpn") addCode(r.model_id, r.value);
  for (const f of ["xiaomi-eprel-codes.json", "google-eprel-codes.json", "eprel-codes-verifies.json"]) {
    const p = path.join(root, "data", "sources", f);
    if (!fs.existsSync(p)) continue;
    for (const [m, e] of Object.entries((JSON.parse(fs.readFileSync(p, "utf8")).models ?? {}) as Record<string, { codes: string[] }>)) for (const c of e.codes) addCode(m, c);
  }
  // Identifiants européens déclarés à EPREL (variante UE : un iPhone américain porte un autre numéro A####).
  const eprel = path.join(root, "data", "sources", "eprel-releve.json");
  if (fs.existsSync(eprel))
    for (const [m, e] of Object.entries((JSON.parse(fs.readFileSync(eprel, "utf8")).models ?? {}) as Record<string, { code?: string }>)) if (e.code) addCode(m, e.code);
  // Codes Samsung : seul le code de base (SMA576B) identifie le modèle ; la référence complète vaut pour la capacité.
  for (const [m, set] of codes) if (m.startsWith("samsung-")) codes.set(m, new Set([...set].filter((k) => /^SM[A-Z]\d{3}[A-Z]$/.test(k))));
  const configs = db.prepare(`SELECT c.model_id, c.storage_gb, m.name, b.name brand FROM configs c JOIN models m ON m.id=c.model_id JOIN brands b ON b.id=m.brand_id
    WHERE c.storage_gb > 0 AND m.is_test=0`).all() as { model_id: string; storage_gb: number; name: string; brand: string }[];
  const out: ConfigIdentity[] = [];
  for (const c of configs) {
    const forCfg = ids.filter((r) => r.model_id === c.model_id && r.storage_gb === c.storage_gb);
    const cfg: ConfigIdentity = {
      modelId: c.model_id, brandName: c.brand, modelName: c.name, storageGb: c.storage_gb,
      gtins: new Set(forCfg.filter((r) => r.scheme === "gtin").map((r) => digits(r.value).padStart(13, "0"))),
      mpns: new Set(forCfg.filter((r) => r.scheme === "mpn").map((r) => r.value.toUpperCase())),
      codes: codes.get(c.model_id) ?? new Set(),
    };
    for (const g of [...cfg.gtins]) cfg.gtins.add(g.replace(/^0+/, ""));
    if (cfg.gtins.size || cfg.mpns.size || cfg.codes.size) out.push(cfg);
  }
  return out;
}

// ───────────── Appels à l'API ─────────────

interface Ctx { token: string; calls: number; max: number; campaign: string | null }
async function api<T>(ctx: Ctx, url: string): Promise<T | null> {
  if (ctx.calls >= ctx.max) return null;
  ctx.calls++;
  const headers: Record<string, string> = { Authorization: `Bearer ${ctx.token}`, "X-EBAY-C-MARKETPLACE-ID": "EBAY_FR", "Accept-Language": "fr-FR" };
  if (ctx.campaign) headers["X-EBAY-C-ENDUSERCTX"] = `affiliateCampaignId=${ctx.campaign}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

const SEARCH = "https://api.ebay.com/buy/browse/v1/item_summary/search";
const storageLabel = (gb: number) => (gb >= 1024 ? `${gb / 1024}To` : `${gb}Go`);

/** Lit les offres eBay de toutes les configurations rattachables. Notes : volumes et motifs d'exclusion. */
export async function readEbayOffers(db: DatabaseSync, notes: string[], env: Record<string, string | undefined> = process.env): Promise<OfferInput[]> {
  const ctx: Ctx = { token: await token(), calls: 0, max: Number(env.EBAY_MAX_CALLS ?? 3000), campaign: env.EBAY_CAMPAIGN_ID?.trim() || null };
  const perClass = Number(env.EBAY_DETAILS_PER_CONDITION ?? 3);
  const reasons = new Map<string, number>();
  const offers: OfferInput[] = [];
  const configs = configIdentities(db);
  for (const cfg of configs) {
    const filter = `conditionIds:{${OFFER_CONDITION_IDS.join("|")}},buyingOptions:{FIXED_PRICE},itemLocationCountry:FR,priceCurrency:EUR,deliveryCountry:FR`;
    const searches = [
      new URLSearchParams({ q: `${cfg.brandName} ${cfg.modelName} ${storageLabel(cfg.storageGb)}`, category_ids: "9355", limit: "50", filter }),
      ...[...cfg.gtins].filter((g) => g.length === 13).slice(0, 2).map((g) => new URLSearchParams({ gtin: g, category_ids: "9355", limit: "50", filter })),
    ];
    const seen = new Map<string, EbayItemDetail>();
    for (const p of searches) {
      const r = await api<{ itemSummaries?: EbayItemDetail[] }>(ctx, `${SEARCH}?${p}`);
      for (const it of r?.itemSummaries ?? []) seen.set(it.itemId, it);
    }
    // Présélection sur le résumé, puis détail des moins chères par état (le détail porte vendeur, EAN, caractéristiques).
    const byClass = new Map<string, EbayItemDetail[]>();
    for (const it of seen.values()) {
      const cls = conditionOf(it.conditionId);
      if (!cls || EXCLUDE_TITLE.some(([re]) => re.test(it.title))) continue;
      const st = storageFromLabel(it.title);
      if (st !== null && st !== cfg.storageGb) continue;
      byClass.set(cls, [...(byClass.get(cls) ?? []), it]);
    }
    for (const list of byClass.values()) {
      list.sort((a, b) => Number(a.price?.value ?? Infinity) - Number(b.price?.value ?? Infinity));
      let kept = false;
      for (const s of list.slice(0, perClass)) {
        const it = await api<EbayItemDetail>(ctx, `https://api.ebay.com/buy/browse/v1/item/${encodeURIComponent(s.itemId)}`);
        if (!it) { reasons.set("détail indisponible", (reasons.get("détail indisponible") ?? 0) + 1); continue; }
        const o = offerFromItem(it, cfg);
        if ("reason" in o) { reasons.set(o.reason, (reasons.get(o.reason) ?? 0) + 1); continue; }
        offers.push(o);
        kept = true;
        break; // l'offre vérifiée la moins chère de cet état suffit
      }
      if (!kept) reasons.set("aucune annonce vérifiable pour cet état", (reasons.get("aucune annonce vérifiable pour cet état") ?? 0) + 1);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  const models = new Set(offers.map((o) => o.modelId)).size;
  notes.push(`${configs.length} configurations rattachables interrogées, ${ctx.calls} appels (plafond ${ctx.max}) ; ${offers.length} offres vérifiées sur ${models} modèles`);
  notes.push(`exclusions : ${[...reasons].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(", ") || "aucune"}`);
  if (ctx.calls >= ctx.max) notes.push("plafond d'appels atteint : configurations restantes non interrogées (EBAY_MAX_CALLS)");
  return offers;
}
