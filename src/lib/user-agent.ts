/**
 * En-tête User-Agent des scripts d'import : nom du client, version et moyen de contact, comme l'exige la politique
 * d'accès aux API Wikimedia (https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy) — jamais un navigateur imité.
 * Contact : la page publique /contact du site (adresse de production, jamais localhost).
 */
export function botUserAgent(env: Record<string, string | undefined> = process.env): string {
  const site = (env.SITE_URL?.trim() || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "") || "https://pickjust.vercel.app").replace(/\/$/, "");
  const base = /localhost|127\.0\.0\.1/.test(site) ? "https://pickjust.vercel.app" : site;
  return `PickJustCatalogBot/1.0 (+${base}/contact) catalogue-smartphones-import`;
}
