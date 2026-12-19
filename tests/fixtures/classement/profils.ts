// Cas de diagnostic du classement (étape 1) : profils A à G, catalogue figé et téléphones FICTIFS.
// Tout identifiant « fictif-… » est inventé pour isoler une règle : aucune de ces fiches ni de ces offres n'existe.
// Le catalogue réel figé (catalogue-2026-12-19.json) est produit par scripts/classement-instantane.ts.
import fs from "node:fs";
import path from "node:path";
import type { Answers, CandidateModel, OfferLite } from "../../../src/lib/engine";
import type { SupportRow } from "../../../src/lib/support";
import type { Model } from "../../../scripts/diagnostic/trace";

/** Date figée : toutes les offres sont comparées à cet instant. */
export const FIGE = new Date("2026-12-19T12:00:00Z");

let cache: Model[] | null = null;
/** Catalogue réel figé au 19-12-2026 (282 modèles publiés ; offres réelles et reconstituées). */
export function catalogueFige(): Model[] {
  cache ??= (JSON.parse(fs.readFileSync(path.join(__dirname, "catalogue-2026-12-19.json"), "utf8")) as { models: Model[] }).models;
  return cache;
}

// ───────── Fabrique de téléphones fictifs ─────────

const support = (end: string | null): SupportRow => ({
  os_launch: null, os_latest_verified: null, upgrade_commitment: null, upgrade_count: null, upgrades_delivered: null, upgrade_end: null,
  upgrade_end_precision: null, security_years: null, security_end: end, security_end_precision: end ? "jour" : null, security_end_confirmed: end ? 1 : 0,
  security_frequency: null, source_name: "fictif", source_url: null, policy_url: null, checked_at: null,
});

export interface Fictif {
  id: string; price: number; specs: Record<string, unknown>; autonomy_h?: number; securityEnd?: string | null;
  reviews?: CandidateModel["reviews"]; storage?: number; release?: string;
}

export function fictif(f: Fictif): Model {
  const offer: OfferLite = {
    id: `${f.id}:offre`, condition: "neuf", seller: "Vendeur fictif", platform: null, price: f.price, mandatory_fees: 0, shipping: 0,
    available: true, checked_at: "2026-12-19T06:00:00Z", url: "https://example.test/fictif", grade: null, battery_note: null, warranty: null,
    returns_policy: null, stock: "en_stock", capacity_status: "confirmee", variant_check: "ok", currency: "EUR", price_conditions: null,
  };
  return {
    id: f.id, name: f.id.replace(/^fictif-/, "Fictif ").replace(/-/g, " "), brand_id: "fictif", brand_name: "Fictif", os: "android",
    form_factor: "classique", image: null, release_date: f.release ?? "2026-03-01",
    specs: { ip: "IP68", wireless: true, dual_sim: true, five_g: true, screen_tech: "AMOLED", ...f.specs },
    measured: f.autonomy_h ? { autonomy_h: f.autonomy_h } : {}, support: support(f.securityEnd === undefined ? "2032-03-01" : f.securityEnd),
    net5g: "oui", reviews: f.reviews ?? {},
    configs: [{ id: `${f.id}-${f.storage ?? 256}`, storage_gb: f.storage ?? 256, ram_gb: (f.specs.ram_gb as number) ?? null, offers: [offer] }],
    storages: [f.storage ?? 256], minNew: f.price, minRefurb: null, priceNote: null,
  };
}

const camHaut = "50 Mpx principal, 12 Mpx ultra grand-angle, 10 Mpx téléobjectif";
const camEntree = "50 Mpx principal, 2 Mpx macro";

/** A et B : un entrée de gamme à grosse batterie face à des haut de gamme équilibrés (750–999 €). */
export const POOL_A: Model[] = [
  fictif({ id: "fictif-entree-batterie", price: 300, specs: { chip_score: 38, chip_tier: 2, chip_gaming: 30, refresh_hz: 120, ram_gb: 8, battery_mah: 7000, screen_in: 6.8, optical_zoom: 1, ois: false, cameras: camEntree, video: "4K à 30 i/s", weight_g: 215, width_mm: 77 }, autonomy_h: 60, securityEnd: "2030-03-01" }),
  fictif({ id: "fictif-haut-equilibre-1", price: 999, specs: { chip_score: 96, chip_tier: 5, chip_gaming: 95, refresh_hz: 120, ram_gb: 12, battery_mah: 5000, screen_in: 6.7, optical_zoom: 5, ois: true, cameras: camHaut, video: "8K à 30 i/s, 4K à 60 i/s", screen_tech: "LTPO AMOLED", weight_g: 210, width_mm: 76 }, autonomy_h: 52, securityEnd: "2033-03-01" }),
  fictif({ id: "fictif-haut-equilibre-2", price: 899, specs: { chip_score: 92, chip_tier: 5, chip_gaming: 90, refresh_hz: 120, ram_gb: 12, battery_mah: 5100, screen_in: 6.6, optical_zoom: 3, ois: true, cameras: camHaut, video: "4K à 60 i/s", weight_g: 195, width_mm: 75 }, autonomy_h: 54, securityEnd: "2033-03-01" }),
  fictif({ id: "fictif-haut-equilibre-3", price: 749, specs: { chip_score: 85, chip_tier: 4, chip_gaming: 82, refresh_hz: 120, ram_gb: 8, battery_mah: 4900, screen_in: 6.4, optical_zoom: 3, ois: true, cameras: camHaut, video: "4K à 60 i/s", weight_g: 185, width_mm: 72 }, autonomy_h: 50, securityEnd: "2032-09-01" }),
];

/** F : mêmes caractéristiques photo et vidéo, tests réels divergents, puis données manquantes et sources contradictoires. */
const camF = { chip_score: 70, chip_tier: 4, refresh_hz: 120, ram_gb: 8, battery_mah: 5000, screen_in: 6.5, optical_zoom: 3, ois: true, cameras: camHaut, video: "4K à 60 i/s", weight_g: 190, width_mm: 74 };
const src = (n: number, level: "tres_bon" | "correct" | "faible") => ({ source: `Test fictif ${n}`, url: `https://example.test/test-${n}`, level });
export const POOL_F_DIVERGENT: Model[] = [
  fictif({ id: "fictif-photo-teste-bon", price: 500, specs: camF, reviews: { photo: { verdict: "tres_bon", count: 2, sources: [src(1, "tres_bon"), src(2, "tres_bon")] }, video: { verdict: "tres_bon", count: 2, sources: [src(1, "tres_bon"), src(2, "tres_bon")] } } }),
  fictif({ id: "fictif-photo-teste-faible", price: 500, specs: camF, reviews: { photo: { verdict: "faible", count: 2, sources: [src(3, "faible"), src(4, "faible")] }, video: { verdict: "faible", count: 2, sources: [src(3, "faible"), src(4, "faible")] } } }),
];
export const POOL_F_MANQUANT: Model[] = [
  fictif({ id: "fictif-photo-teste-bon", price: 500, specs: camF, reviews: { photo: { verdict: "tres_bon", count: 2, sources: [src(1, "tres_bon"), src(2, "tres_bon")] } } }),
  fictif({ id: "fictif-photo-sans-test", price: 500, specs: camF }),
  fictif({ id: "fictif-photo-sans-ois-publiee", price: 500, specs: { ...camF, ois: undefined } }),
];
export const POOL_F_CONTRADICTOIRE: Model[] = [
  fictif({ id: "fictif-photo-avis-partages", price: 500, specs: camF, reviews: { photo: { verdict: "partage", count: 2, sources: [src(5, "tres_bon"), src(6, "faible")] } } }),
  fictif({ id: "fictif-photo-sans-test", price: 500, specs: camF }),
];

/** G : 1 000 € sans aucun premium disponible, puis un ancien haut de gamme soldé à 500 €, puis un modèle coûteux faible. */
export const POOL_G_SANS_PREMIUM: Model[] = [
  fictif({ id: "fictif-milieu-1", price: 449, specs: { chip_score: 55, chip_tier: 3, chip_gaming: 50, refresh_hz: 120, ram_gb: 8, battery_mah: 5500, screen_in: 6.7, optical_zoom: 1, ois: true, cameras: "50 Mpx principal, 8 Mpx ultra grand-angle", video: "4K à 30 i/s" }, autonomy_h: 55 }),
  fictif({ id: "fictif-milieu-2", price: 399, specs: { chip_score: 48, chip_tier: 3, chip_gaming: 45, refresh_hz: 120, ram_gb: 8, battery_mah: 6000, screen_in: 6.7, optical_zoom: 1, ois: true, cameras: "50 Mpx principal, 8 Mpx ultra grand-angle", video: "4K à 30 i/s" }, autonomy_h: 58 }),
  fictif({ id: "fictif-entree-1", price: 229, specs: { chip_score: 30, chip_tier: 2, chip_gaming: 25, refresh_hz: 90, ram_gb: 6, battery_mah: 5000, screen_in: 6.7, optical_zoom: 1, ois: false, cameras: camEntree, video: "1080p à 30 i/s" }, autonomy_h: 50 }),
];
export const ANCIEN_HAUT_SOLDE = fictif({ id: "fictif-ancien-haut-solde", price: 500, release: "2024-02-01", securityEnd: "2029-02-01", specs: { chip_score: 82, chip_tier: 5, chip_gaming: 80, refresh_hz: 120, ram_gb: 8, battery_mah: 4500, screen_in: 6.6, optical_zoom: 3, ois: true, cameras: camHaut, video: "8K à 24 i/s, 4K à 60 i/s", screen_tech: "LTPO AMOLED" }, autonomy_h: 44 });
export const COUTEUX_FAIBLE = fictif({ id: "fictif-couteux-faible", price: 950, specs: { chip_score: 30, chip_tier: 2, chip_gaming: 25, refresh_hz: 90, ram_gb: 6, battery_mah: 5000, screen_in: 6.7, optical_zoom: 1, ois: false, cameras: camEntree, video: "1080p à 30 i/s" }, autonomy_h: 48 });

// ───────── Profils ─────────

const base = (p: Partial<Answers>): Answers => ({ budget: 400, conditions: ["neuf"], priorities: ["photo"], os: "android", usage: "moyen", usages: ["photo"], ...p });

export interface Cas { id: string; titre: string; answers: Answers; pool: "fige" | Model[] }

const A: Answers = base({ budget: 1000, usage: "intensif", usages: [], priorities: ["autonomie", "fluidite", "photo"] });
const C: Answers = base({ budget: 1200, usage: "intensif", usages: ["travail"], priorities: ["longevite", "fluidite", "autonomie"], size: "compact", needWireless: true, needWater: true });
const E2: Answers = base({});

export const CAS: Cas[] = [
  { id: "A-fictif", titre: "A · 1 000 €, intensif, autonomie › fluidité › photo — entrée de gamme 300 € contre haut de gamme 750–999 € (fictifs)", answers: A, pool: POOL_A },
  { id: "A-reel", titre: "A · même profil sur le catalogue figé", answers: A, pool: "fige" },
  { id: "B-economie", titre: "B · profil A avec l'économie explicite en 3e priorité (fictifs)", answers: { ...A, priorities: ["autonomie", "fluidite", "prix"] }, pool: POOL_A },
  { id: "B-economie-1re", titre: "B · profil A avec le prix en 1re priorité (fictifs)", answers: { ...A, priorities: ["prix", "autonomie", "fluidite"] }, pool: POOL_A },
  { id: "B-haut-de-gamme", titre: "B · profil A, « Haut de gamme uniquement » (étape 2 ; en 4.20.22 l'option n'existait pas)", answers: { ...A, range: "haut" }, pool: POOL_A },
  { id: "B-haut-prix", titre: "B · « Haut de gamme uniquement » avec le prix en 1re priorité (fictifs)", answers: { ...A, range: "haut", priorities: ["prix", "autonomie", "fluidite"] }, pool: POOL_A },
  { id: "B-eco", titre: "B · profil A, « Économiser au maximum » (fictifs)", answers: { ...A, range: "eco" }, pool: POOL_A },
  { id: "A-toutes-gammes", titre: "A · profil A, « Le meilleur dans mon budget » (préférence automatique désactivée, fictifs)", answers: { ...A, range: "meilleur" }, pool: POOL_A },
  { id: "C-compact", titre: "C · 1 200 €, travail intensif, longévité › fluidité › autonomie, compact préféré, étanche + sans fil", answers: C, pool: "fige" },
  { id: "C-libre", titre: "C · même profil, sans préférence de taille", answers: { ...C, size: null }, pool: "fige" },
  { id: "D-jeu", titre: "D · 500 €, intensif, jeux › fluidité › autonomie, grand écran, 5G", answers: base({ budget: 500, usage: "intensif", usages: ["jeux"], priorities: ["jeux", "fluidite", "autonomie"], size: "grand", need5g: true }), pool: "fige" },
  { id: "D-video", titre: "D · 600 €, intensif, filmer, vidéo › photo › écran", answers: base({ budget: 600, usage: "intensif", usages: ["video"], priorities: ["video", "photo", "ecran"] }), pool: "fige" },
  { id: "E-50", titre: "E · 50 € neuf, appels, priorité prix, système ouvert (aucune offre vérifiée)", answers: base({ budget: 50, usage: "leger", usages: ["appels"], priorities: ["prix"], os: "any" }), pool: "fige" },
  { id: "E-400", titre: "E · 400 € Android, photo (témoin P01)", answers: E2, pool: "fige" },
  { id: "E-200", titre: "E · 200 € Android, photo", answers: { ...E2, budget: 200 }, pool: "fige" },
  { id: "E-200-ios", titre: "E · 200 € iPhone, photo", answers: { ...E2, budget: 200, os: "ios" }, pool: "fige" },
  { id: "E-compact", titre: "E · 400 € Android, photo, compact préféré", answers: { ...E2, size: "compact" }, pool: "fige" },
  { id: "E-compact-exige", titre: "E · 400 € Android, photo, compact exigé", answers: { ...E2, size: "compact", sizeStrict: true }, pool: "fige" },
  { id: "F-divergent", titre: "F · mêmes caractéristiques photo/vidéo, tests divergents (fictifs)", answers: base({ budget: 600, usages: ["photo", "video"], priorities: ["photo", "video"] }), pool: POOL_F_DIVERGENT },
  { id: "F-manquant", titre: "F · données manquantes : sans test, stabilisation non publiée (fictifs)", answers: base({ budget: 600, priorities: ["photo"] }), pool: POOL_F_MANQUANT },
  { id: "F-contradictoire", titre: "F · sources contradictoires (avis partagés) contre aucun test (fictifs)", answers: base({ budget: 600, priorities: ["photo"] }), pool: POOL_F_CONTRADICTOIRE },
  { id: "G-sans-premium", titre: "G · 1 000 €, aucun premium disponible (fictifs)", answers: A, pool: POOL_G_SANS_PREMIUM },
  { id: "G-ancien-solde", titre: "G · + ancien haut de gamme soldé à 500 € (fictifs)", answers: A, pool: [...POOL_G_SANS_PREMIUM, ANCIEN_HAUT_SOLDE] },
  { id: "G-couteux-faible", titre: "G · + modèle coûteux objectivement faible à 950 € (fictifs)", answers: A, pool: [...POOL_G_SANS_PREMIUM, ANCIEN_HAUT_SOLDE, COUTEUX_FAIBLE] },
];

export const poolOf = (c: Cas): Model[] => (c.pool === "fige" ? catalogueFige() : c.pool);
