// Lecture des faits de chaque fiche pour le statut éditorial (src/lib/validation.ts). Lecture seule sur la base ;
// les décisions manuelles vivent dans data/sources/validations.json (versionné, réversible par Git).
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { excludedSql } from "./brand-policy";
import { catalogPolicy, reliableOfferSql } from "./catalog-policy";
import { evaluate, type Evaluation, type ManualEntry, type ModelFacts, type SpecFact } from "./validation";

export interface ValidationFile { _about?: string; models: Record<string, ManualEntry> }

export const validationsPath = (root = process.cwd()) => path.join(root, "data", "sources", "validations.json");

export function readValidations(root = process.cwd()): ValidationFile {
  const f = validationsPath(root);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : { models: {} };
}

export function writeValidations(v: ValidationFile, root = process.cwd()) {
  const sorted = Object.fromEntries(Object.entries(v.models).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(validationsPath(root), JSON.stringify({ ...v, models: sorted }, null, 2) + "\n");
}

export interface AdminRow extends ModelFacts { evaluation: Evaluation; publicNow: boolean; auditDecision: string | null }

const json = (s: string) => { try { return JSON.parse(s); } catch { return s; } };

export function loadFacts(db: DatabaseSync, today = new Date().toISOString().slice(0, 10)): AdminRow[] {
  const all = <T,>(sql: string) => db.prepare(sql).all() as T[];
  const proofs = (() => {
    const f = path.join(process.cwd(), "data", "sources", "catalog-proofs.json");
    return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")).models as Record<string, { officialName?: string }>) : {};
  })();
  const manual = readValidations().models;

  const models = all<{ id: string; name: string; brand_id: string; brand_name: string; release_date: string | null; release_level: string; release_source: string | null }>(
    `SELECT m.id, m.name, m.brand_id, b.name brand_name, m.release_date, m.release_level, m.release_source
     FROM models m JOIN brands b ON b.id=m.brand_id WHERE m.is_test=0 AND ${excludedSql("m.brand_id")} ORDER BY b.name, m.name`);
  const group = <T extends { model_id: string }>(rows: T[]) => {
    const g = new Map<string, T[]>();
    for (const r of rows) (g.get(r.model_id) ?? g.set(r.model_id, []).get(r.model_id)!).push(r);
    return g;
  };
  const specs = group(all<{ model_id: string; key: string; value: string; level: string; source_name: string; source_url: string | null }>(
    "SELECT model_id, key, value, level, source_name, source_url FROM specs WHERE kind='annonce'"));
  const configs = group(all<{ model_id: string; storage_gb: number; ram_gb: number | null }>("SELECT model_id, storage_gb, ram_gb FROM configs"));
  const media = group(all<{ model_id: string; url: string; source_url: string; provider: string; quality: string | null }>(
    "SELECT model_id, url, source_url, provider, quality FROM media WHERE kind='photo'"));
  const audit = new Map(all<{ model_id: string; decision: string; reason: string | null; net5g: string | null; fr_kind: string | null; fr_url: string | null; public: number }>(
    "SELECT model_id, decision, reason, net5g, fr_kind, fr_url, public FROM catalog_audit").map((r) => [r.model_id, r]));
  const support = new Map(all<{ model_id: string } & Record<string, unknown>>("SELECT * FROM support").map((r) => [r.model_id, r]));
  const offers = group(all<{ model_id: string; condition: string; price: number; mandatory_fees: number | null; shipping: number | null; reliable: number; available: number; stock: string; checked_at: string; variant_check: string | null; seller: string; ram_gb: number | null }>(
    `SELECT c.model_id, o.condition, o.price, o.mandatory_fees, o.shipping, (CASE WHEN ${reliableOfferSql(catalogPolicy())} THEN 1 ELSE 0 END) reliable,
       o.available, o.stock, o.checked_at, o.variant_check, o.seller, o.ram_gb
     FROM offers o JOIN configs c ON c.id=o.config_id WHERE o.is_test=0 AND o.is_demo=0`));
  // Capacités traçables : offre d'une boutique officielle, code produit avec capacité, ou fiche constructeur relevée.
  const traced = new Set([
    ...all<{ model_id: string }>("SELECT DISTINCT c.model_id FROM offers o JOIN configs c ON c.id=o.config_id WHERE o.is_test=0").map((r) => r.model_id),
    ...all<{ model_id: string }>("SELECT DISTINCT model_id FROM product_ids WHERE storage_gb IS NOT NULL").map((r) => r.model_id),
    ...all<{ model_id: string }>("SELECT DISTINCT model_id FROM specs WHERE key='ram_gb' AND level IN ('officiel','autorise')").map((r) => r.model_id),
  ]);

  return models.map((m) => {
    const a = audit.get(m.id);
    const s = support.get(m.id) as ModelFacts["support"] & { model_id: string } | undefined;
    const facts: ModelFacts = {
      ...m,
      audit: a ? { decision: a.decision, reason: a.reason, net5g: a.net5g, fr_kind: a.fr_kind, fr_url: a.fr_url } : null,
      officialName: proofs[m.id]?.officialName ?? null,
      specs: Object.fromEntries((specs.get(m.id) ?? []).map((r) => [r.key, { value: json(r.value), level: r.level, source_name: r.source_name, source_url: r.source_url } satisfies SpecFact])),
      configs: (configs.get(m.id) ?? []).map(({ storage_gb, ram_gb }) => ({ storage_gb, ram_gb })),
      storageTraced: traced.has(m.id),
      support: s ?? null,
      media: (media.get(m.id) ?? []).map(({ url, source_url, provider, quality }) => ({ url, source_url, provider, quality })),
      offers: (offers.get(m.id) ?? []).map((o) => ({
        condition: o.condition, total: Math.round((o.price + (o.mandatory_fees ?? 0) + (o.shipping ?? 0)) * 100) / 100, reliable: o.reliable === 1,
        available: o.available === 1, stock: o.stock, checked_at: o.checked_at, variant_check: o.variant_check, seller: o.seller, ram_gb: o.ram_gb,
      })),
    };
    return { ...facts, evaluation: evaluate(facts, manual[m.id], today), publicNow: a?.public === 1, auditDecision: a?.decision ?? null };
  });
}

/**
 * Enregistre le statut éditorial de chaque fiche (table publication_status, recalculée entièrement) :
 * « conditions_ok » = aucune condition manquante hormis la validation manuelle ; « validated » = validation manuelle faite.
 * N'efface aucune donnée source ; seule cette table dérivée est remplacée.
 */
export function writePublicationStatus(db: DatabaseSync, today = new Date().toISOString().slice(0, 10)) {
  const rows = loadFacts(db, today);
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM publication_status");
    const ins = db.prepare("INSERT INTO publication_status (model_id, status, conditions_ok, validated, commercial, updated_at) VALUES (?,?,?,?,?,?)");
    const manual = readValidations().models;
    for (const r of rows) {
      const e = r.evaluation;
      const ok = e.status === "PUBLISHED" || (e.status === "PENDING" && e.issues.every((i) => i.category === "validation"));
      ins.run(r.id, e.status, ok ? 1 : 0, manual[r.id]?.validated_at ? 1 : 0, e.commercial, now);
    }
    db.exec("COMMIT");
  } catch (err) { db.exec("ROLLBACK"); throw err; }
  return rows.length;
}
