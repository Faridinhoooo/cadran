// Écran « pas encore d'offre vérifiée » : où chercher quand PickJust n'a aucun prix qui convient.
// Rien n'est inventé : aucun prix n'est attribué à un modèle sans relevé, aucune fourchette n'est promise.
// Les liens sont des recherches neutres (sans affiliation) déjà filtrées sur le budget quand le site le permet.
import { segmentOf, type Segment } from "./chips";
import { meetsModelRequirements, type Answers, type CandidateModel } from "./engine";

export interface LeadInput extends Pick<CandidateModel, "os" | "specs" | "net5g" | "form_factor" | "brand_id"> {
  id: string;
  release_date: string | null;
  minNew: number | null;
  minRefurb: number | null;
  priceNote: { price: number } | null;
  storages: number[];
}

/** Gammes cohérentes avec le budget (d'après la puce, jamais d'après un prix supposé). */
export function segmentsForBudget(budget: number): Segment[] {
  return budget < 400 ? ["entree"] : budget <= 800 ? ["entree", "milieu"] : ["entree", "milieu", "haut"];
}

/**
 * Modèles du catalogue sans aucun prix connu, de la gamme qui correspond au budget, qui respectent les exigences
 * du visiteur (système, marques, 5G, eSIM, étanchéité…). Les plus récents d'abord, une marque différente à chaque
 * fois tant que c'est possible.
 */
export function catalogLeads<T extends LeadInput>(models: T[], answers: Answers, limit = 6, today = new Date()): T[] {
  const segments = segmentsForBudget(answers.budget);
  const eligible = models
    .filter((m) => m.minNew === null && m.minRefurb === null && m.priceNote === null)
    .filter((m) => meetsModelRequirements(m, answers))
    // Stockage exigé : seule une capacité publiée le satisfait (une capacité inconnue ne valide rien).
    .filter((m) => !answers.minStorage || m.storages.some((g) => g >= answers.minStorage!))
    .sort((a, b) => (b.release_date ?? "").localeCompare(a.release_date ?? ""));
  const pool = eligible.filter(m => {
    const seg = segmentOf(m.specs);
    return seg !== null && segments.includes(seg);
  });
  // Un ancien modèle peut garder une puce haut de gamme. Sans prix connu, ne le proposer en seconde main que s'il est
  // assez ancien pour se trouver couramment à ce budget (selon sa marque et sa version), sinon aucune piste.
  if (!pool.length && answers.budget >= 200 && answers.conditions.some(c => c !== "neuf")) {
    pool.push(...eligible.filter(m => {
      const floor = usedAgeFloor(m, answers.budget);
      if (floor === null || !m.release_date) return false;
      return (today.getTime() - Date.parse(m.release_date)) / (365.25 * 864e5) >= floor;
    }));
  }
  const out: T[] = [];
  for (const m of pool) if (out.length < limit && !out.some((o) => o.brand_id === m.brand_id)) out.push(m);
  for (const m of pool) if (out.length < limit && !out.includes(m)) out.push(m);
  return out;
}

/** Version d'un modèle, de la moins chère à la plus chère : base, « Pro » ou « Plus », « Pro Max » ou « Ultra », pliable. */
export function modelTier(m: Pick<LeadInput, "id" | "form_factor">): "base" | "pro" | "max" | "pliable" {
  const id = m.id.toLowerCase();
  if (m.form_factor === "pliable" || /(fold|flip|razr)/.test(id)) return "pliable";
  if (/(pro-max|ultra|ultimate)/.test(id)) return "max";
  if (/(^|-)(pro|plus)(-|$)|\+/.test(id)) return "pro";
  return "base";
}

/**
 * Âge minimal (en années) pour qu'un ancien modèle se trouve couramment d'occasion sous ce budget, quand PickJust
 * n'a relevé aucun prix pour lui. Repères prudents d'après la cote de l'occasion en France : un iPhone perd sa valeur
 * bien plus lentement qu'un Android, une version « Pro Max », « Ultra » ou pliable garde un prix élevé plus longtemps.
 * null : modèle à ne pas proposer (gamme inconnue).
 */
export function usedAgeFloor(m: Pick<LeadInput, "id" | "brand_id" | "form_factor" | "specs">, budget: number): number | null {
  const seg = segmentOf(m.specs);
  if (seg === null) return null;
  // Tranche de budget : moins de 250 €, moins de 400 €, moins de 700 €, au-delà. Âges en années, du moins cher au plus cher.
  const band = budget < 250 ? 0 : budget < 400 ? 1 : budget < 700 ? 2 : 3;
  const pick = (ages: [number, number, number, number]) => ages[band];
  const tier = modelTier(m);
  // Pliable : prix neuf très élevé, la cote reste haute plusieurs années, quelle que soit la puce.
  if (tier === "pliable") return pick([7, 6, 4, 3]);
  if (m.brand_id === "apple") return pick({ base: [6, 5, 3, 2], pro: [7, 6, 4, 3], max: [8, 7, 4, 3] }[tier] as [number, number, number, number]);
  if (seg === "haut") return pick({ base: [4, 3, 2, 1], pro: [5, 4, 3, 2], max: [5, 4, 3, 2] }[tier] as [number, number, number, number]);
  if (seg === "milieu") return tier === "max" ? pick([4, 3, 2, 1]) : pick([2, 1, 0, 0]);
  return 0;
}

export interface SearchLink {
  id: "google" | "backmarket" | "leboncoin" | "ebay";
  label: string;
  hint: string;
  url: string;
}

/** Ce que l'on cherche, en mots : « iPhone », « Samsung ou Google », « smartphone Android », « smartphone ». */
export function searchSubject(answers: Answers, brandName: (id: string) => string): string {
  if (answers.os === "ios") return "iPhone";
  const brands = (answers.includeBrands ?? []).map(brandName);
  if (brands.length) return [...new Set(brands)].join(" ou ");
  return answers.os === "android" ? "smartphone Android" : "smartphone";
}

/** Recherches sur les grandes plateformes, selon les états acceptés, avec le budget comme plafond quand c'est possible. */
export function budgetSearchLinks(answers: Answers, brandName: (id: string) => string): SearchLink[] {
  const subject = searchSubject(answers, brandName);
  const max = Math.floor(answers.budget);
  const q = encodeURIComponent(subject);
  const links: SearchLink[] = [];
  if (answers.conditions.includes("neuf"))
    links.push({ id: "google", label: "Neuf sur Google Shopping", hint: `Toutes enseignes · « ${subject} moins de ${max} € »`, url: `https://www.google.com/search?udm=28&q=${encodeURIComponent(`${subject} moins de ${max} €`)}` });
  if (answers.conditions.includes("reconditionne"))
    links.push({ id: "backmarket", label: "Reconditionné sur Back Market", hint: "Remis en état par des pros, garanti 12 mois · trie par prix croissant", url: `https://www.backmarket.fr/fr-fr/search?q=${q}` });
  if (answers.conditions.includes("occasion")) {
    links.push({ id: "leboncoin", label: "Occasion sur Leboncoin", hint: `Entre particuliers · jusqu'à ${max} €`, url: `https://www.leboncoin.fr/recherche?category=17&text=${q}&price=0-${max}` });
    links.push({ id: "ebay", label: "Occasion sur eBay", hint: `Vendeurs notés · jusqu'à ${max} €`, url: `https://www.ebay.fr/sch/i.html?_nkw=${q}&LH_ItemCondition=3000&_udhi=${max}` });
  }
  return links;
}
