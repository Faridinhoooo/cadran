// Identité de l'éditeur et de l'hébergeur (mentions légales, LCEN art. 6). Valeurs à renseigner par variables
// d'environnement serveur dans .env.local ou chez l'hébergeur — jamais inventées ici.
const v = (k: string) => process.env[k]?.trim() || null;

/** Adresse officielle du site (domaine pickjust.fr ; www.pickjust.fr et pickjust.vercel.app y redirigent). */
export const OFFICIAL_URL = "https://pickjust.fr";
/** Adresse publique de contact du site (boîte créée et testée par l'éditeur). */
export const CONTACT_EMAIL = "contact@pickjust.fr";

export function siteConfig() {
  const affiliate = v("AFFILIATION_ACTIVE") === "1";
  return {
    name: "PickJust",
    url: siteUrl(),
    editor: {
      name: v("EDITEUR_NOM"), // personne physique ou raison sociale
      status: v("EDITEUR_STATUT"), // ex. « Entrepreneur individuel », « SAS au capital de … »
      address: v("EDITEUR_ADRESSE"),
      email: CONTACT_EMAIL, // adresse publique unique ; EDITEUR_EMAIL n'est plus affichée
      siren: v("EDITEUR_SIREN"),
      publicationDirector: v("DIRECTEUR_PUBLICATION"),
    },
    /** Sans nom d'éditeur déclaré : particulier non professionnel (LCEN art. 6, III, 2 — anonymat possible). */
    // Des commissions d'affiliation sont une activité commerciale : le régime anonyme ne s'applique plus, et les champs
    // d'identité manquants s'affichent « À compléter » plutôt qu'une mention « sans activité commerciale » devenue fausse.
    nonProfessional: !v("EDITEUR_NOM") && !affiliate,
    host: hostInfo(),
    /** Liens affiliés actifs : à passer à « 1 » dès qu'un flux d'affiliation est branché. */
    affiliate,
  };
}

/**
 * Attribut rel des liens vers une offre marchande : « sponsored » dès que l'affiliation est active
 * (lien rémunéré signalé aux moteurs de recherche), jamais sur les liens neutres de recherche.
 */
export function offerRel(affiliate = siteConfig().affiliate): string {
  return affiliate ? "sponsored noopener noreferrer" : "noopener noreferrer";
}

export const MISSING = "À compléter (variable d'environnement manquante)";

/**
 * Adresse publique du site (canoniques, sitemap, robots.txt, Open Graph, données structurées) : sur Vercel, toujours
 * l'adresse officielle, quel que soit le domaine qui sert la page ; ailleurs SITE_URL si elle est fournie, sinon le
 * serveur local.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.VERCEL === "1") return OFFICIAL_URL;
  const explicit = env.SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  return "http://localhost:3000";
}

/**
 * Hébergeur : variables HEBERGEUR_* si fournies ; sur Vercel, coordonnées publiées par Vercel Inc. dans ses
 * conditions d'utilisation (https://vercel.com/legal/terms, § 23.3.4). Aucun numéro de téléphone n'y est publié.
 */
function hostInfo() {
  const name = v("HEBERGEUR_NOM");
  if (name || process.env.VERCEL !== "1") {
    return { name, address: v("HEBERGEUR_ADRESSE"), phone: v("HEBERGEUR_TELEPHONE"), contact: null as string | null };
  }
  return {
    name: "Vercel Inc.",
    address: "440 N Barranca Ave #4133, Covina, CA 91723, États-Unis",
    phone: v("HEBERGEUR_TELEPHONE"),
    contact: "https://vercel.com/help",
  };
}
