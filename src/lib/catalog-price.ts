type Prices = { minNew: number | null; minRefurb: number | null };

/** Sans filtre d'état, le prix le plus bas détermine une seule gamme par modèle. */
export function catalogPrice(model: Prices, state?: string): number {
  if (state === "neuf") return model.minNew ?? Infinity;
  if (state === "reconditionne") return model.minRefurb ?? Infinity;
  return Math.min(model.minNew ?? Infinity, model.minRefurb ?? Infinity);
}

export function inPriceBand(price: number, min: number, max: number): boolean {
  return Number.isFinite(price) && price > min && price <= max;
}
