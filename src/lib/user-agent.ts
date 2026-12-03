import { OFFICIAL_URL, siteUrl } from "./site-config";
/**
 * En-tête User-Agent des scripts d'import : nom du client, version et moyen de contact, comme l'exige la politique
 * d'accès aux API Wikimedia (https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy) — jamais un navigateur imité.
 * Contact : la page publique /contact du site (adresse de production, jamais localhost).
 */
export function botUserAgent(env: Record<string, string | undefined> = process.env): string {
  const site = siteUrl(env);
  const base = /localhost|127\.0\.0\.1/.test(site) ? OFFICIAL_URL : site;
  return `PickJustCatalogBot/1.0 (+${base}/contact) catalogue-smartphones-import`;
}
