import { positioning } from "./duelContext";

type Model = { id: string; brand_id: string; name: string; release_date?: string | null };

const parse = (id: string) => {
  const m = /^(.*?)(\d+)(.*)$/.exec(id.replace(/-5g$/, ""));
  return m ? { prefix: m[1], suffix: m[3], generation: Number(m[2]) } : null;
};

/**
 * Le modèle à chercher d'occasion quand le N°1 est déjà proposé en neuf ou reconditionné :
 * chercher le même modèle sur Leboncoin n'apporte rien, on vise la gamme au-dessus.
 * D'abord la génération suivante de la même lignée (Galaxy S24 → Galaxy S25),
 * sinon la version supérieure de la même génération (Galaxy S24 → Galaxy S24 Ultra).
 */
export function stepUpModel<T extends Model>(base: Model, catalog: T[], exclude: Set<string>, today = new Date()): { model: T; why: "suivante" | "superieure" } | null {
  const b = parse(base.id);
  if (!b) return null;
  const released = (m: Model) => !m.release_date || m.release_date <= today.toISOString().slice(0, 10);
  const pool = catalog.filter(m => m.id !== base.id && !exclude.has(m.id) && m.brand_id === base.brand_id && released(m));
  const next = pool.find(m => {
    const p = parse(m.id);
    return p && p.prefix === b.prefix && p.suffix === b.suffix && p.generation === b.generation + 1;
  });
  if (next) return { model: next, why: "suivante" };
  const rank = positioning(base.id).rank;
  if (rank === undefined) return null;
  const above = pool
    .filter(m => { const p = parse(m.id); return p && p.prefix === b.prefix && p.generation === b.generation; })
    .map(m => ({ m, r: positioning(m.id).rank }))
    .filter((x): x is { m: T; r: number } => x.r !== undefined && x.r > rank)
    .sort((x, y) => x.r - y.r)[0];
  return above ? { model: above.m, why: "superieure" } : null;
}
