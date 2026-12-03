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

/**
 * Domaines qui refusent les robots identifiés (réponse 403 à notre User-Agent, robots.txt compris) : aucune requête
 * automatisée n'y est faite, et aucune identité de navigateur n'est jamais utilisée pour passer outre.
 * Constaté le 03-12-2026 : mi.com (boutique et service de produits Xiaomi France).
 */
export const REFUSED_HOSTS = ["mi.com", "www.mi.com", "ams-go.buy.mi.com"];

export function accessRefused(url: string): boolean {
  try {
    return REFUSED_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Requête d'un import : toujours avec l'identité du robot ; jamais vers un domaine qui refuse les robots. */
export function assertAllowed(url: string): void {
  if (accessRefused(url)) throw new Error(`accès automatisé refusé par ${new URL(url).hostname} : requête non effectuée`);
}
