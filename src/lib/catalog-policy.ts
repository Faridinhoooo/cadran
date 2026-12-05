// Règle de publication : quels téléphones sont visibles sur le site (data/sources/catalog-policy.json).
import fs from "node:fs";
import path from "node:path";

export interface CatalogPolicy {
  publishOnlyPriced: boolean;
  acceptStartingPrices: boolean;
  maxOfferAgeDays: number;
  /**
   * Étape C (filtrage public par statut éditorial, table publication_status) :
   * « aucun » = pas de filtrage (choix actuel) ; « conditions_remplies » = fiches dont toutes les conditions
   * sont réunies, validation manuelle comprise ou non (aperçu local) ; « valides » = fiches PUBLISHED seulement
   * (conditions réunies ET validation manuelle). Les autres fiches restent en base, jamais supprimées.
   */
  publicationFilter: PublicationFilter;
  /**
   * Règle de publication : « actuelle » = 5G + présence en France depuis 2023 (table catalog_audit, choix actuel) ;
   * « 5g_france_support24 » = règle préparée : 5G + commercialisation en France sans borne de date + au moins 24 mois
   * de correctifs de sécurité restants, recalculés à la date de la requête (table catalog_eligibility, scripts/eligibility.ts) ;
   * « france_support24 » = même règle sans exigence 5G (4G acceptée ; la 5G devient une préférence de l'utilisateur).
   */
  publicationRule?: PublicationRule;
}

export type PublicationRule = "actuelle" | "5g_france_support24" | "france_support24";
const RULES: PublicationRule[] = ["actuelle", "5g_france_support24", "france_support24"];

/** Règle effective : celle du fichier versionné ; en local seulement (jamais sur Vercel), CATALOG_PUBLICATION_RULE permet de la tester. */
export function publicationRuleFrom(fileValue: unknown, env: Record<string, string | undefined> = process.env): PublicationRule {
  const local = env.VERCEL !== "1" ? env.CATALOG_PUBLICATION_RULE : undefined;
  for (const v of [local, fileValue]) if (RULES.includes(v as PublicationRule)) return v as PublicationRule;
  return "actuelle";
}

export type PublicationFilter = "aucun" | "conditions_remplies" | "valides";
const FILTERS: PublicationFilter[] = ["aucun", "conditions_remplies", "valides"];

/**
 * Réglage effectif du filtrage : celui du fichier versionné ; en local seulement (jamais sur Vercel),
 * la variable CATALOG_PUBLICATION_FILTER permet de tester l'étape C sans modifier le fichier ni le site en ligne.
 */
export function publicationFilterFrom(fileValue: unknown, env: Record<string, string | undefined> = process.env): PublicationFilter {
  const local = env.VERCEL !== "1" ? env.CATALOG_PUBLICATION_FILTER : undefined;
  for (const v of [local, fileValue]) if (FILTERS.includes(v as PublicationFilter)) return v as PublicationFilter;
  return "aucun";
}

let cache: CatalogPolicy | null = null;

export function catalogPolicy(root = process.cwd()): CatalogPolicy {
  if (cache) return cache;
  const f = path.join(root, "data", "sources", "catalog-policy.json");
  const j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  cache = {
    publishOnlyPriced: j.publishOnlyPriced !== false,
    acceptStartingPrices: j.acceptStartingPrices === true,
    maxOfferAgeDays: Number(j.maxOfferAgeDays ?? 3),
    publicationFilter: publicationFilterFrom(j.publicationFilter),
    publicationRule: publicationRuleFrom(j.publicationRule),
  };
  return cache;
}

/** Condition SQL d'une offre fiable (alias de table : o). */
export function reliableOfferSql(p: CatalogPolicy, now = new Date()): string {
  const cutoff = new Date(now.getTime() - p.maxOfferAgeDays * 864e5).toISOString();
  return [
    "o.available=1", "o.is_test=0", "o.is_demo=0", "o.stock<>'rupture'",
    "COALESCE(o.variant_check,'')<>'ecart'",
    "COALESCE(o.currency,'EUR')='EUR'", "o.price_conditions IS NULL",
    `o.checked_at >= '${cutoff}'`,
    p.acceptStartingPrices ? "1=1" : "o.capacity_status='confirmee'",
  ].join(" AND ");
}

/** Condition SQL « modèle avec au moins une offre fiable » (alias de table : m), quelle que soit la règle d'affichage. */
export function pricedModelSql(p: CatalogPolicy = catalogPolicy(), now = new Date()): string {
  return `m.id IN (SELECT c.model_id FROM offers o JOIN configs c ON c.id=o.config_id WHERE ${reliableOfferSql(p, now)})`;
}

/**
 * Condition SQL « modèle publié » (alias de table : m) : smartphone 5G proposé en France, établi par l'audit
 * (scripts/audit.ts, table catalog_audit). Même règle pour le catalogue, la recherche, les fiches, le comparateur,
 * les compteurs et les recommandations.
 */
export function publishedModelSql(p: CatalogPolicy = catalogPolicy(), now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  const audited = p.publicationRule === "5g_france_support24"
    ? `m.id IN (SELECT model_id FROM catalog_eligibility WHERE decision='éligible' AND publish_until > '${day}')`
    : p.publicationRule === "france_support24"
      ? `m.id IN (SELECT model_id FROM catalog_eligibility WHERE decision_4g='éligible' AND publish_until_4g > '${day}')`
      : "m.id IN (SELECT model_id FROM catalog_audit WHERE public=1)";
  const parts = [audited];
  if (p.publicationFilter === "conditions_remplies") parts.push("m.id IN (SELECT model_id FROM publication_status WHERE conditions_ok=1)");
  if (p.publicationFilter === "valides") parts.push("m.id IN (SELECT model_id FROM publication_status WHERE status='PUBLISHED')");
  if (p.publishOnlyPriced) parts.push(pricedModelSql(p, now));
  return parts.join(" AND ");
}
