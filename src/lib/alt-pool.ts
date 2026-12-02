import "server-only";
// Modèles publiés, réduits à ce qu'utilisent les alternatives et les duels (mis en cache 10 minutes).
import { catalogSummaries } from "./queries";
import type { AltCandidate } from "./insights";

let cache: { at: number; pool: AltCandidate[] } | null = null;

export function altPool(): AltCandidate[] {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.pool;
  const pool = catalogSummaries().map((m) => ({
    id: m.id, name: m.name, os: m.os, form_factor: m.form_factor,
    // Plus bas prix relevé, neuf ou reconditionné (le même chiffre que « dès … » au catalogue).
    price: m.minNew !== null || m.minRefurb !== null ? Math.min(m.minNew ?? Infinity, m.minRefurb ?? Infinity) : null, specs: m.specs,
  }));
  cache = { at: Date.now(), pool };
  return pool;
}
