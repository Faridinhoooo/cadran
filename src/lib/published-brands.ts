import type { DatabaseSync } from "node:sqlite";
import { excludedSql } from "./brand-policy";
import { catalogPolicy, publishedModelSql, type CatalogPolicy } from "./catalog-policy";

/**
 * Marques ayant au moins un smartphone publié, au sens du catalogue (REDMI et POCO comptent avec Xiaomi).
 * Partagé par /api/sante (état en ligne) et par le contrôle du déploiement (scripts/import.ts).
 */
export function publishedBrands(db: DatabaseSync, p: CatalogPolicy = catalogPolicy(), now = new Date()): string[] {
  return (db.prepare(`SELECT DISTINCT COALESCE(b.parent_id, b.id) id FROM models m JOIN brands b ON b.id=m.brand_id
    WHERE m.is_test=0 AND ${excludedSql("m.brand_id")} AND ${publishedModelSql(p, now)} ORDER BY 1`).all() as { id: string }[]).map((r) => r.id);
}

/**
 * Contrôle avant mise en ligne : une marque visible sur le site ne doit disparaître que pour une raison réelle,
 * c'est-à-dire parce que la période de publication de tous ses smartphones est terminée (fin du suivi à 24 mois).
 * Toute autre disparition (source injoignable, preuve non relue ce jour-là…) est signalée pour arrêter le déploiement.
 */
export function unexplainedBrandLosses(db: DatabaseSync, online: string[], p: CatalogPolicy = catalogPolicy(), now = new Date()): string[] {
  const kept = new Set(publishedBrands(db, p, now));
  const day = now.toISOString().slice(0, 10);
  const col = p.publicationRule === "5g_france_support24" ? "publish_until" : "publish_until_4g";
  const lost: string[] = [];
  for (const brand of online.filter((b) => !kept.has(b))) {
    const ends = (db.prepare(`SELECT e.${col} AS until FROM models m JOIN brands b ON b.id=m.brand_id
      LEFT JOIN catalog_eligibility e ON e.model_id=m.id WHERE m.is_test=0 AND COALESCE(b.parent_id, b.id)=?`).all(brand) as { until: string | null }[]);
    const expired = ends.length > 0 && ends.every((r) => r.until !== null && r.until <= day);
    if (!expired) lost.push(brand);
  }
  return lost;
}
