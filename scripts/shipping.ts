// Conditions de livraison publiées par les boutiques officielles (data/sources/shipping-policies.json).
// Une offre dont la livraison est inconnue devient « livraison gratuite » seulement si la boutique est le vendeur
// et si le prix atteint le seuil publié ; le coût total livré devient alors connu. Sinon rien ne change.
import fs from "node:fs";
import path from "node:path";

export interface ShippingPolicy { seller: string; freeFrom: number; quote: string; url: string; checked_at: string }
type Offer = { seller: string; price: number; shipping: number | null; shippingStatus: string; shippingNote: string | null };

export function loadShippingPolicies(root = process.cwd()): Record<string, ShippingPolicy> {
  const f = path.join(root, "data", "sources", "shipping-policies.json");
  if (!fs.existsSync(f)) return {};
  const j = JSON.parse(fs.readFileSync(f, "utf8")) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(j).filter(([k]) => !k.startsWith("_"))) as Record<string, ShippingPolicy>;
}

export function applyShippingPolicy<T extends Offer>(o: T, policy: ShippingPolicy | undefined): T {
  if (!policy || o.shipping !== null || o.seller !== policy.seller || !(o.price >= policy.freeFrom)) return o;
  const rule = policy.freeFrom > 0 ? `dès ${policy.freeFrom} €` : "sans minimum d'achat";
  const note = `Livraison standard gratuite ${rule} en France métropolitaine selon ${policy.url} (relu le ${policy.checked_at})`;
  return { ...o, shipping: 0, shippingStatus: "gratuite_annoncee", shippingNote: o.shippingNote ? `${note} ; ${o.shippingNote}` : note };
}
