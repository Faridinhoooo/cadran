/**
 * Étape 3 bis — plan d'une campagne de relevés (reprise sûre), SANS rien programmer ni collecter.
 *
 * Trois natures de travail, jamais confondues :
 *  - « sans_source »       : modèle sans aucun prix utilisable et jamais examiné (ou réexamen dû) ;
 *  - « echeance »          : variante dont le dernier relevé vieillit (15 j à renouveler, 20 j prioritaire, > 30 j hors délai) ;
 *  - « frais_a_confirmer » : offre récente dont la livraison est inconnue (total non confirmé) ;
 *  - « a_reverifier »      : relevé de moins de 30 jours mais inutilisable (rupture, écart de variante, total incomplet) ;
 *  - « echec_temporaire »  : examen interrompu (page indisponible, erreur réseau…) : repris à la campagne suivante.
 * La progression (data/prix-import/progression.json) n'est jamais effacée à la main : une entrée « examiné, absent »
 * redevient à faire après `reexamineAfterDays` jours (défaut 14), ou tout de suite avec --reexaminer.
 *
 * Simulation : CATALOG_DB=… node --conditions=react-server --import tsx scripts/prix/couverture.ts --date=… --campagne
 */

export type CampaignReason = "echeance" | "frais_a_confirmer" | "a_reverifier" | "echec_temporaire" | "sans_source" | "reexamen";
/** Ordre de passage : protéger d'abord la couverture existante (échéances), puis compléter les totaux, puis élargir. */
export const CAMPAIGN_ORDER: CampaignReason[] = ["echeance", "frais_a_confirmer", "a_reverifier", "echec_temporaire", "sans_source", "reexamen"];

export interface CampaignVariant { storage: number; condition: string; status: string; observedAt: string | null; renew: string }
export interface CampaignModel { id: string; status: string; variants: CampaignVariant[] }
export interface CampaignItem { id: string; motif: CampaignReason; detail: string; variantes: string[] }
export interface CampaignSkip { id: string; raison: string }

const DAY = 864e5;
/** Date en tête d'une entrée de progression : « 19-12-2026 · … » ; null si absente (entrée alors toujours à réexaminer). */
export function progressDate(entry: string): Date | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(entry.trim());
  return m ? new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00Z`) : null;
}
export const isTemporaryFailure = (entry: string) => /échec temporaire|echec temporaire/i.test(entry);

export function campaignPlan(models: CampaignModel[], done: Record<string, string>, today: Date, opts: { reexamineAfterDays?: number; force?: boolean } = {}): { items: CampaignItem[]; skipped: CampaignSkip[] } {
  const after = opts.reexamineAfterDays ?? 14;
  const items: CampaignItem[] = [];
  const skipped: CampaignSkip[] = [];
  for (const m of models) {
    const aging = m.variants.filter((v) => v.renew === "a_renouveler" || v.renew === "prioritaire" || v.renew === "hors_delai");
    const fees = m.variants.filter((v) => v.status === "actuel_frais");
    // Relevé de moins de 30 jours mais inutilisable (rupture, écart de variante, total incomplet) : à revérifier, pas « sans source ».
    const recentUnusable = m.variants.filter((v) => v.status === "historique" && v.observedAt !== null && today.getTime() - Date.parse(v.observedAt) <= 30 * DAY);
    if (aging.length) {
      // Échéance par variante : la date à laquelle le relevé sort de la fenêtre de 30 jours.
      items.push({ id: m.id, motif: "echeance", detail: aging.map((v) => `${v.storage} Go ${v.condition} : ${v.renew}, sort le ${v.observedAt ? new Date(Date.parse(v.observedAt) + 30 * DAY).toISOString().slice(0, 10) : "?"}`).join(" ; "), variantes: aging.map((v) => `${v.storage} Go ${v.condition}`) });
      continue;
    }
    if (fees.length && m.status === "actuel_frais") {
      items.push({ id: m.id, motif: "frais_a_confirmer", detail: "livraison inconnue : total non confirmé", variantes: fees.map((v) => `${v.storage} Go ${v.condition}`) });
      continue;
    }
    if (recentUnusable.length && m.status === "historique") {
      items.push({ id: m.id, motif: "a_reverifier", detail: recentUnusable.map((v) => `${v.storage} Go ${v.condition} relevé le ${v.observedAt!.slice(0, 10)}`).join(" ; "), variantes: recentUnusable.map((v) => `${v.storage} Go ${v.condition}`) });
      continue;
    }
    if (m.status !== "inconnu" && m.status !== "historique") continue;
    const entry = done[m.id];
    if (!entry) { items.push({ id: m.id, motif: "sans_source", detail: "jamais examiné", variantes: m.variants.map((v) => `${v.storage} Go ${v.condition}`) }); continue; }
    if (isTemporaryFailure(entry)) { items.push({ id: m.id, motif: "echec_temporaire", detail: entry, variantes: [] }); continue; }
    const d = progressDate(entry);
    const age = d ? (today.getTime() - d.getTime()) / DAY : Infinity;
    if (opts.force || age >= after) items.push({ id: m.id, motif: "reexamen", detail: `examiné ${d ? `le ${d.toISOString().slice(0, 10)}` : "sans date"} : ${entry}`, variantes: [] });
    else skipped.push({ id: m.id, raison: `examiné le ${d!.toISOString().slice(0, 10)}, réexamen à partir du ${new Date(d!.getTime() + after * DAY).toISOString().slice(0, 10)}` });
  }
  items.sort((a, b) => CAMPAIGN_ORDER.indexOf(a.motif) - CAMPAIGN_ORDER.indexOf(b.motif));
  return { items, skipped };
}

// ───────── Tentatives par source (étape 3C) ─────────
// Une recherche infructueuse chez un vendeur ne clôt jamais la recherche chez les autres : la progression est suivie
// par source, modèle, variante, état et campagne (data/prix-import/tentatives.json). L'historique n'est jamais effacé.

export type AttemptResult = "trouve" | "absent" | "tiers_seulement" | "ambigu" | "ecart_variante" | "echec_temporaire" | "bloque" | "non_autorise";
export interface Attempt {
  campagne: string; source: string; modelId: string; storageGb?: number | null; condition?: string;
  resultat: AttemptResult; date: string; note?: string;
}
/** Sources couvertes par les lots 01-02 du 19-12-2026 (progression.json historique). */
export const LEGACY_SOURCES = ["manuel-boulanger", "manuel-electro-depot"] as const;

/** Convertit l'ancienne progression (par modèle) en tentatives des deux sources qu'elle concernait réellement. */
export function legacyAttempts(done: Record<string, string>): Attempt[] {
  const out: Attempt[] = [];
  for (const [modelId, entry] of Object.entries(done)) {
    const d = progressDate(entry);
    for (const source of LEGACY_SOURCES) out.push({ campagne: "3-lots-01-02", source, modelId, resultat: isTemporaryFailure(entry) ? "echec_temporaire" : "absent", date: (d ?? new Date(0)).toISOString(), note: entry });
  }
  return out;
}

/** Progression vue par UNE source : seules ses propres tentatives comptent (la plus récente par modèle). */
export function doneFor(source: string, attempts: Attempt[]): Record<string, string> {
  const last = new Map<string, Attempt>();
  for (const t of attempts) if (t.source === source) { const p = last.get(t.modelId); if (!p || t.date > p.date) last.set(t.modelId, t); }
  const fmt = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
  return Object.fromEntries([...last].map(([id, t]) => [id, `${fmt(t.date)} · ${t.source} · ${t.resultat === "echec_temporaire" ? "échec temporaire" : t.resultat}${t.note ? ` · ${t.note}` : ""}`]));
}
