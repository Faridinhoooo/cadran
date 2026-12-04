/**
 * Adaptateurs de sources d'offres : chaque réseau ou place de marché produit des offres normalisées (OfferInput,
 * identiques pour toutes les sources), enregistrées par la même étape commune (runOfferSource : garde-fou de chute
 * brutale, dernières données valides, offres non revues passées indisponibles). Aucun champ propre à un réseau
 * n'entre dans le cœur du code.
 *
 * Ajouter un réseau (Kwanko, Effinity, Rakuten Advertising…) = écrire un adaptateur ici, le déclarer dans
 * src/lib/offer-sources.ts, sans toucher au moteur. Un adaptateur n'est branché qu'une fois l'inscription acceptée.
 * Les flux CSV/XML génériques passent déjà par MERCHANT_FEEDS (scripts/feeds.ts), réseau désigné par le préfixe.
 */
import type { DatabaseSync } from "node:sqlite";
import type { OfferInput } from "./import";
import { ebayConfigured } from "./ebay";
import { readEbayOffers } from "./ebay-offers";

export interface OfferAdapter {
  /** Identifiant de source (offers.source), déclaré dans src/lib/offer-sources.ts. */
  source: string;
  /** Nom de l'étape dans le journal d'import. */
  label: string;
  configured(): boolean;
  /** Variables manquantes, pour le journal. */
  missing: string;
  read(db: DatabaseSync, notes: string[]): Promise<OfferInput[]>;
}

export const OFFER_ADAPTERS: OfferAdapter[] = [
  {
    source: "ebay-fr",
    label: "eBay — neuf et reconditionné (vendeurs professionnels)",
    configured: ebayConfigured,
    missing: "EBAY_CLIENT_ID, EBAY_CLIENT_SECRET et EBAY_IMPORT_ACTIVE=1",
    read: readEbayOffers,
  },
];
