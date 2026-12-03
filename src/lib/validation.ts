/**
 * Statut éditorial d'un smartphone : PUBLISHED / PENDING / REVIEW / REJECTED (étape A : calculé et affiché dans
 * l'administration locale, sans effet sur le site public).
 *
 * Principes :
 *  - une donnée présente n'est pas une donnée vérifiée : seules les sources « officiel » (page constructeur, EPREL)
 *    et « autorise » (fiche fabricant Open Icecat du code exact) comptent comme vérifiées ;
 *  - une information MANQUANTE (absente) est distinguée d'une information NON VÉRIFIÉE (présente, source éditoriale
 *    ou communautaire) et d'une information INCORRECTE (contradiction détectée) ;
 *  - la validation technique est indépendante de la disponibilité commerciale : le prix n'est jamais une condition
 *    de publication, il est évalué à part ;
 *  - aucune valeur n'est déduite ni complétée.
 */

export type Status = "PUBLISHED" | "PENDING" | "REVIEW" | "REJECTED";
export type Nature = "manquant" | "non_verifie" | "incorrect" | "non_conforme";
export type Category = "identite" | "specs" | "photo" | "source" | "maj_os" | "securite" | "support24" | "validation";

export const CATEGORY_LABEL: Record<Category, string> = {
  identite: "Identité du modèle",
  specs: "Caractéristiques techniques",
  photo: "Photographie",
  source: "Source officielle (date, 5G, France)",
  maj_os: "Mises à jour majeures du système",
  securite: "Mises à jour de sécurité",
  support24: "Support restant inférieur à 24 mois",
  validation: "Validation manuelle",
};

export const NATURE_LABEL: Record<Nature, string> = {
  manquant: "Manquant",
  non_verifie: "Non vérifié",
  incorrect: "Incorrect ou contradictoire",
  non_conforme: "Non conforme",
};

export interface Issue { code: string; category: Category; nature: Nature; label: string; fix: string }

export interface SpecFact { value: unknown; level: string; source_name: string; source_url: string | null }
export interface SupportFact {
  level: string | null;
  upgrade_commitment: string | null; upgrade_count: number | null; upgrade_end: string | null;
  security_years: number | null; security_end: string | null;
  source_name: string | null; source_url: string | null; policy_url: string | null; checked_at: string | null;
}
export interface MediaFact { url: string; source_url: string; provider: string; quality: string | null }
export interface OfferFact { condition: string; total: number; reliable: boolean; available: boolean; stock: string; checked_at: string; variant_check: string | null; seller: string; ram_gb?: number | null }

export interface ModelFacts {
  id: string; name: string; brand_id: string; brand_name: string;
  release_date: string | null; release_level: string; release_source: string | null;
  audit: { decision: string; reason: string | null; net5g: string | null; fr_kind: string | null; fr_url: string | null } | null;
  officialName: string | null;
  specs: Record<string, SpecFact>;
  configs: { storage_gb: number; ram_gb: number | null }[];
  /** Capacités relevées sur une source traçable (boutique officielle, page constructeur, code produit). */
  storageTraced: boolean;
  support: SupportFact | null;
  media: MediaFact[];
  offers: OfferFact[];
}

export interface ManualEntry {
  /** Validation de publication par l'éditeur (date ISO). */
  validated_at?: string;
  note?: string;
  /** Contrôle visuel des photos : url → « ok » (bon modèle) ou « incorrecte ». */
  photos?: Record<string, "ok" | "incorrecte">;
}

export type Commercial = "prix_verifie" | "prix_obsolete" | "indisponible" | "aucune_offre";
export const COMMERCIAL_LABEL: Record<Commercial, string> = {
  prix_verifie: "Prix vérifié",
  prix_obsolete: "Prix obsolète",
  indisponible: "Indisponible (rupture ou retiré)",
  aucune_offre: "Aucune offre relevée",
};

export interface Evaluation {
  status: Status;
  issues: Issue[];
  /** Conditions remplies sur le total des conditions de publication. */
  passed: number; total: number;
  commercial: Commercial;
  /** Prix vérifié le plus bas (neuf), sinon dernier prix relevé (marqué obsolète). */
  price: { amount: number; verified: boolean } | null;
  osPolicy: string; securityPolicy: string;
  monthsLeft: number | null;
}

export const VERIFIED_LEVELS = new Set(["officiel", "autorise"]);
/** Niveaux acceptés pour une date de lancement : officiel, ou corroboré par deux sources fiables concordantes. */
export const DATE_LEVELS = new Set(["officiel", "autorise", "corrobore"]);
const verified = (f?: SpecFact | null) => !!f && VERIFIED_LEVELS.has(f.level);

/** Caractéristiques exigées pour publier (la RAM et le stockage sont aussi contrôlés par variante). */
export const KEY_SPECS: [key: string, label: string][] = [
  ["chip", "processeur"], ["screen_in", "taille d'écran"], ["battery_mah", "batterie"], ["cameras", "appareils photo"],
  ["weight_g", "poids"], ["five_g", "compatibilité 5G"], ["ram_gb", "mémoire vive"],
];

/** Plages plausibles : une valeur hors plage est signalée incorrecte, jamais corrigée. */
const RANGES: Record<string, [number, number]> = { screen_in: [3.5, 9], battery_mah: [1500, 12000], weight_g: [90, 350], ram_gb: [2, 24] };

/** Sources que PickJust n'utilise pas. */
export const BANNED_SOURCES = /lesnumeriques\.com|01net\.com|frandroid\.com|numerama\.com/i;

const REJECTED_DECISIONS = new Set(["4G uniquement", "doublon", "hors périmètre"]);

/** Date d'application de l'écoconception des smartphones (règlement (UE) 2023/1670). */
export const ECODESIGN_START = "2025-06-20";
/** Borne basse de fin des correctifs pour un modèle déclaré dans EPREL avec N ans de mises à jour. */
export function eprelSecurityLowerBound(years: number): string {
  return `${Number(ECODESIGN_START.slice(0, 4)) + Math.floor(years)}${ECODESIGN_START.slice(4)}`;
}

function monthsBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + ((m2 || 1) - (m1 || 1)) - ((d2 || 1) < (d1 || 1) ? 1 : 0);
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Mots distinctifs du nom (hors marque) attendus dans le nom de fichier d'une photo libre. */
export function photoMatchesName(sourceUrl: string, name: string, brand: string): boolean {
  let file = sourceUrl;
  try { file = decodeURIComponent(sourceUrl.split("/").pop() ?? sourceUrl); } catch { /* nom brut */ }
  const f = ` ${fold(file).replace(/[^a-z0-9+]+/g, " ")} `;
  const words = (s: string) => fold(s).replace(/[^a-z0-9+]+/g, " ").split(" ").filter(Boolean);
  const tokens = words(name).filter((t) => !words(brand).includes(t));
  if (!tokens.every((t) => f.includes(` ${t} `))) return false;
  // Un mot de déclinaison absent du nom (« Pro », « Max »…) signale la photo d'un modèle voisin.
  return !VARIANT_WORDS.some((w) => f.includes(` ${w} `) && !tokens.includes(w));
}
const VARIANT_WORDS = ["pro", "max", "plus", "ultra", "mini", "fe", "lite", "neo", "edge", "fold", "flip", "air", "xl"];

export function evaluate(m: ModelFacts, manual: ManualEntry | undefined, today: string): Evaluation {
  const issues: Issue[] = [];
  const add = (code: string, category: Category, nature: Nature, label: string, fix: string) => issues.push({ code, category, nature, label, fix });
  let total = 0;
  const check = (ok: boolean) => { total++; return ok; };

  // ── Identité
  if (!check(!m.officialName || m.officialName === m.name))
    add("nom", "identite", "incorrect", `Nom affiché « ${m.name} », nom officiel « ${m.officialName} »`, "Corriger le nom commercial (l'adresse de la fiche peut rester)");
  if (!check(!!m.audit && m.audit.net5g === "oui"))
    add("variante_5g", "source", m.audit?.net5g === "non" ? "non_conforme" : "manquant", "Variante 5G exacte non établie par une fiche réseau officielle", "Ajouter la page réseau constructeur ou la fiche Icecat du code exact (catalog-proofs.json)");
  if (!check(!!m.audit?.fr_url))
    add("france", "source", "manquant", "Aucune preuve de vente en France depuis 2023", "Ajouter une preuve : boutique officielle, opérateur, enseigne ou contrôle ANFR");

  // Sources exclues par la ligne éditoriale : la donnée est gardée en base, mais la fiche passe en révision.
  const banned = [m.release_source, ...Object.values(m.specs).map((f) => f.source_url), m.support?.source_url].filter((u): u is string => !!u && BANNED_SOURCES.test(u));
  if (banned.length) add("source_exclue", "source", "incorrect", `${banned.length} donnée(s) tirée(s) d'une source exclue (Les Numériques, 01net, Frandroid, Numerama)`, "Remplacer par une source officielle, puis retirer l'ancienne mention");

  // ── Date de commercialisation : date ou période (mois, année) de lancement française ou européenne documentée,
  // officielle ou corroborée par au moins deux sources fiables concordantes. Le jour exact n'est pas exigé.
  // Les autres conditions (vente depuis 2023, référence européenne, présence en France, 24 mois de correctifs) sont
  // contrôlées par l'audit et par la section sécurité.
  if (!m.release_date) { check(false); add("date", "source", "manquant", "Date ou période de lancement absente", "Relever la période de lancement française ou européenne (communiqué, page officielle, ou deux sources fiables concordantes)"); }
  else if (!check(DATE_LEVELS.has(m.release_level)))
    add("date", "source", "non_verifie", `Date ${m.release_date} issue d'une source ${m.release_level === "communautaire" ? "communautaire" : "éditoriale à revérifier"}`, "Confirmer la période sur une page officielle ou par deux sources fiables concordantes");
  else if (m.release_date > today && m.offers.some((o) => o.available))
    add("date_future", "source", "incorrect", `Date de sortie ${m.release_date} postérieure à aujourd'hui alors que des offres existent`, "Vérifier la date de commercialisation");

  // ── Caractéristiques
  for (const [key, label] of KEY_SPECS) {
    const f = m.specs[key];
    // La 5G de la variante exacte est établie par l'audit (fiche réseau officielle ou preuve vérifiée à la main).
    if (key === "five_g" && m.audit?.net5g === "oui") { check(true); continue; }
    // Apple ne publie pas la mémoire vive de ses iPhone : la RAM n'est pas exigée pour cette marque (vérifiée si renseignée).
    if (key === "ram_gb" && m.brand_id === "apple" && !f && !m.configs.some((c) => c.ram_gb)) continue;
    const ramFromConfigs = key === "ram_gb" && m.configs.some((c) => c.storage_gb > 0 && c.ram_gb);
    if (!f && !ramFromConfigs) { check(false); add(`spec_${key}`, "specs", "manquant", `${label} : non renseigné`, "Relever la valeur sur la fiche technique officielle"); continue; }
    if (!check(verified(f))) add(`spec_${key}`, "specs", "non_verifie", `${label} : source ${f ? (f.level === "editorial" ? "éditoriale à revérifier" : f.level) : "non tracée (capacités seulement)"}`, "Confirmer sur la fiche officielle ou Open Icecat du code exact");
    const n = typeof f?.value === "number" ? f.value : null;
    const r = RANGES[key];
    if (n !== null && r && (n < r[0] || n > r[1])) add(`range_${key}`, "specs", "incorrect", `${label} : valeur ${n} hors plage plausible`, "Vérifier l'unité et la valeur à la source");
  }
  if (typeof m.specs.chip?.value === "string" && m.specs.chip_score === undefined)
    add("chip_inconnue", "specs", "incorrect", `Processeur « ${m.specs.chip.value} » non identifié (nom imprécis ou inconnu)`, "Indiquer le nom exact de la puce");
  const storages = m.configs.filter((c) => c.storage_gb > 0);
  if (!storages.length) { check(false); add("stockage", "specs", "manquant", "Aucune capacité de stockage par variante", "Relever les capacités (et la RAM de chacune) sur la page officielle"); }
  else if (!check(m.storageTraced)) add("stockage", "specs", "non_verifie", `Capacités ${storages.map((c) => c.storage_gb).join(", ")} Go sans source traçable`, "Confirmer les capacités vendues en France");
  if (storages.some((c) => !c.ram_gb) && storages.some((c) => c.ram_gb)) add("ram_variante", "specs", "manquant", "RAM inconnue pour certaines capacités", "Renseigner la RAM de chaque capacité");
  const ramSpec = typeof m.specs.ram_gb?.value === "number" ? (m.specs.ram_gb.value as number) : null;
  // RAM par capacité et RAM relevée sur chaque offre (une même capacité peut exister en plusieurs RAM : 8 + 256 et 12 + 256).
  const ramCfg = [...new Set([...storages.map((c) => c.ram_gb), ...m.offers.map((o) => o.ram_gb ?? null)].filter((x): x is number => !!x))];
  if (ramSpec !== null && ramCfg.length && !ramCfg.includes(ramSpec))
    add("ram_contradiction", "specs", "incorrect", `RAM ${ramSpec} Go sur la fiche, ${ramCfg.join(" / ")} Go selon les capacités`, "Trancher avec la fiche officielle de chaque variante");

  // ── Photographie
  const decided = manual?.photos ?? {};
  const photos = m.media.filter((p) => decided[p.url] !== "incorrecte");
  const wrong = m.media.filter((p) => decided[p.url] === "incorrecte");
  if (wrong.length) add("photo_incorrecte", "photo", "incorrect", `${wrong.length} photo(s) signalée(s) comme d'un autre modèle ou variante`, "Retirer l'association de ces photos dans la source");
  const exact = photos.filter((p) => p.provider === "Icecat" || decided[p.url] === "ok");
  if (!photos.length) { check(false); add("photo", "photo", "manquant", "Aucune photo : une illustration générique est affichée", "Trouver une photo autorisée du modèle exact (Icecat, Wikimedia)"); }
  else if (!check(exact.length > 0)) {
    const suspect = photos.filter((p) => !photoMatchesName(p.source_url, m.name, m.brand_name));
    if (suspect.length) add("photo_suspecte", "photo", "incorrect", `${suspect.length} photo(s) dont le nom de fichier ne cite pas « ${m.name} »`, "Contrôler visuellement : bon modèle, bonne variante ?");
    add("photo", "photo", "non_verifie", `${photos.length} photo(s) libre(s) non contrôlée(s)`, "Confirmer dans l'administration que la photo montre ce modèle exact");
  }

  // ── Mises à jour : système (majeures) et sécurité, distinguées
  const s = m.support;
  const sOk = !!s && VERIFIED_LEVELS.has(s.level ?? "");
  const eu = m.specs.eu_update_years;
  let osPolicy = "Non documentée", securityPolicy = "Non documentée";
  const osDoc = (sOk && !!(s!.upgrade_count || s!.upgrade_end || s!.upgrade_commitment)) || verified(eu);
  if (osDoc) osPolicy = s?.upgrade_count ? `${s.upgrade_count} versions majeures` : s?.upgrade_end ? `Jusqu'à ${s.upgrade_end}` : eu ? `${eu.value} ans minimum (EPREL)` : "Engagement publié";
  if (!check(osDoc)) {
    if (s?.level === "absence_verifiee") add("maj_os", "maj_os", "non_conforme", "Le fabricant ne publie aucune politique de mises à jour (vérifié)", "Aucune : à réexaminer si le fabricant publie un engagement");
    else add("maj_os", "maj_os", s && (s.upgrade_end || s.upgrade_count) ? "non_verifie" : "manquant", s && (s.upgrade_end || s.upgrade_count) ? "Mises à jour système : source communautaire" : "Mises à jour système : aucune politique documentée", "Relever l'engagement sur la page officielle ou la fiche EPREL");
  }
  let monthsLeft: number | null = null;
  if (sOk && s!.security_end) {
    monthsLeft = monthsBetween(today, s!.security_end);
    securityPolicy = `Jusqu'à ${s!.security_end} (${s!.source_name ?? "source officielle"})`;
    check(true);
    if (m.release_date && s!.security_end < m.release_date)
      add("securite_contradiction", "securite", "incorrect", `Fin des correctifs (${s!.security_end}) antérieure à la sortie (${m.release_date})`, "Vérifier les deux dates à la source");
    if (!check(monthsLeft >= 24))
      add("support24", "support24", "non_conforme", monthsLeft < 0 ? `Correctifs de sécurité terminés depuis ${s!.security_end}` : `Seulement ${monthsLeft} mois de correctifs restants (fin ${s!.security_end})`, "Non publiable selon la règle des 24 mois");
  } else if (verified(eu) && typeof eu!.value === "number" && eu!.value > 0) {
    // Règlement (UE) 2023/1670 : mises à jour (dont sécurité) pendant au moins N ans après la fin de mise sur le marché,
    // obligation applicable depuis le 20 juin 2025. Un modèle déclaré dans EPREL n'a pas cessé d'être mis sur le marché
    // avant cette date : les correctifs sont dus au moins jusqu'au 20 juin 2025 + N ans (borne basse, jamais une échéance).
    const bound = eprelSecurityLowerBound(eu!.value as number);
    monthsLeft = monthsBetween(today, bound);
    securityPolicy = `Au moins jusqu'au ${bound} (borne légale : ${eu!.value} ans déclarés dans EPREL après la fin de mise sur le marché, postérieure au 20 juin 2025)`;
    check(true);
    if (!check(monthsLeft >= 24))
      add("support24", "support24", "non_conforme", `Seulement ${monthsLeft} mois de correctifs garantis par la borne légale (${bound})`, "Non publiable selon la règle des 24 mois");
  } else {
    check(false); check(false);
    if (s?.level === "absence_verifiee") add("securite", "securite", "non_conforme", "Aucune durée de correctifs publiée par le fabricant (vérifié)", "Aucune : à réexaminer si le fabricant publie un engagement");
    else if (sOk && s!.security_years) add("securite", "securite", "manquant", `${s!.security_years} ans annoncés, sans date de départ ni échéance`, "Relever l'échéance datée ou la date de départ officielle");
    else if (s?.security_end) add("securite", "securite", "non_verifie", `Échéance ${s.security_end} issue d'une source communautaire`, "Confirmer l'échéance sur la page officielle du constructeur");
    else add("securite", "securite", "manquant", s?.level === "consulte" ? "Page officielle consultée : aucune durée de correctifs publiée" : "Aucune politique de correctifs documentée", "Relever l'engagement de correctifs sur la page officielle");
  }

  // ── Statut
  const rejected = (m.audit && REJECTED_DECISIONS.has(m.audit.decision)) || issues.some((i) => i.nature === "non_conforme");
  const incorrect = issues.some((i) => i.nature === "incorrect");
  const blocking = issues.length > 0;
  if (!blocking && !manual?.validated_at) add("validation", "validation", "manquant", "Toutes les conditions sont remplies : validation manuelle à faire", "Relire la fiche puis cliquer « Valider la publication »");
  const status: Status = rejected ? "REJECTED" : incorrect ? "REVIEW" : issues.length ? "PENDING" : "PUBLISHED";
  const passed = total - new Set(issues.filter((i) => i.category !== "validation").map((i) => i.code)).size;

  // ── Disponibilité commerciale (indépendante du statut)
  const neuf = m.offers.filter((o) => o.condition === "neuf");
  const rel = m.offers.filter((o) => o.reliable);
  const commercial: Commercial = rel.length ? "prix_verifie" : !m.offers.length ? "aucune_offre" : m.offers.some((o) => o.available && o.stock !== "rupture") ? "prix_obsolete" : "indisponible";
  const relNeuf = rel.filter((o) => o.condition === "neuf");
  const pool = relNeuf.length ? relNeuf : rel;
  const price = pool.length
    ? { amount: Math.min(...pool.map((o) => o.total)), verified: true }
    : (neuf.length || m.offers.length) ? { amount: [...(neuf.length ? neuf : m.offers)].sort((a, b) => b.checked_at.localeCompare(a.checked_at))[0].total, verified: false } : null;

  return { status, issues, passed: Math.max(0, passed), total, commercial, price, osPolicy, securityPolicy, monthsLeft };
}

export const BUDGETS: [label: string, min: number, max: number][] = [
  ["Moins de 200 €", 0, 200], ["200 à 300 €", 200, 300], ["300 à 400 €", 300, 400],
  ["400 à 600 €", 400, 600], ["600 à 800 €", 600, 800], ["Plus de 800 €", 800, Infinity],
];
export function budgetOf(amount: number | null | undefined): string {
  if (amount == null) return "Prix inconnu";
  return BUDGETS.find(([, lo, hi]) => amount >= lo && amount < hi)![0];
}

/** Nombre de corrections bloquantes restantes (hors validation manuelle), pour la priorisation. */
export const remainingFixes = (e: Evaluation) => new Set(e.issues.filter((i) => i.category !== "validation").map((i) => i.code)).size;
