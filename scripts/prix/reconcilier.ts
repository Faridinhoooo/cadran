/**
 * Étape 3 bis · Réconciliation de la couverture tarifaire (lecture seule, aucune écriture en base ni dans le registre).
 *
 * Pour chaque date demandée, calcule le statut de CHAQUE modèle publié (même règle que scripts/prix/couverture.ts) et,
 * pour chaque offre ou relevé écarté, son motif exact (âge en heures, indisponible, écart de variante, frais inconnus…).
 * Produit aussi la matrice de transition par identifiant de modèle entre la première date et les suivantes.
 *
 * Sources possibles :
 *   - une base (CATALOG_DB=…) : offres + relevés (price_observations) + historique (--historique, défaut data/sources/price-history.json) ;
 *   - le catalogue figé de l'étape 2 (--catalogue=tests/fixtures/classement/catalogue-2026-12-19.json) : offres seules.
 *
 * Usage : CATALOG_DB=… node --conditions=react-server --import tsx scripts/prix/reconcilier.ts \
 *           --dates=2026-12-19T11:00:00Z,2026-12-30T11:00:00Z --nom=copie-isolee --sortie=x.md --json=x.json
 */
import fs from "node:fs";
import path from "node:path";
import { isFresh, offerTotal, type OfferLite } from "../../src/lib/engine";
import { ageDays, freshness, latestDated, rejectReason, type PriceObservation } from "../../src/lib/dated-prices";
import { arg } from "./lib";

export type Status = "actuel" | "actuel_frais" | "date" | "historique" | "inconnu";
export const ORDER: Status[] = ["actuel", "actuel_frais", "date", "historique", "inconnu"];
const ALL: ReadonlySet<string> = { has: () => true } as unknown as ReadonlySet<string>;

export interface Variant { configId: string; offers: (OfferLite & { source?: string | null })[]; observations: PriceObservation[]; historyDays: string[] }
export interface ModelIn { id: string; name: string; variants: Variant[] }

/** Motif d'exclusion d'une offre pour le statut « actuel » (null = offre récente retenue). */
export function offerReason(o: OfferLite, today: Date): string | null {
  if (!o.available) return "marquée indisponible (available = 0)";
  if (o.stock === "rupture") return "rupture";
  if (o.is_demo) return "démonstration";
  if (o.variant_check === "ecart") return "écart de variante (contrôle des pages vendeurs)";
  if (o.currency && o.currency !== "EUR") return "hors euro";
  if (o.price_conditions) return "prix sous conditions";
  const age = ageDays(o.checked_at, today);
  if (age < -1) return "date dans le futur (> 24 h)";
  if (age > 3) return `âge ${(age * 24).toFixed(1)} h > 72 h`;
  return null;
}

/** Statut d'une variante×état et motif décisif (même règle que couverture.ts). */
export function variantStatus(v: Variant, cond: string, today: Date): { status: Status; motif: string; amount: number | null; observedAt: string | null } | null {
  const offers = v.offers.filter((o) => o.condition === cond);
  const obs = v.observations.filter((o) => o.condition === cond);
  const hist = v.historyDays;
  if (!offers.length && !obs.length && !hist.length) return null;
  const fresh = offers.filter((o) => isFresh(o, today));
  const complete = fresh.filter((o) => offerTotal(o) !== null);
  if (complete.length) {
    const b = complete.map((o) => ({ t: offerTotal(o)!, d: o.checked_at })).sort((a, b) => a.t - b.t)[0];
    return { status: "actuel", motif: "offre récente, total complet", amount: b.t, observedAt: b.d };
  }
  if (fresh.length) {
    const b = fresh.map((o) => ({ t: o.price + (o.mandatory_fees ?? 0), d: o.checked_at })).sort((a, b) => a.t - b.t)[0];
    return { status: "actuel_frais", motif: "offre récente, livraison inconnue", amount: b.t, observedAt: b.d };
  }
  const d = latestDated(obs, today, ALL);
  if (d) return { status: "date", motif: `dernier relevé admissible (${(ageDays(d.observedAt, today)).toFixed(2)} j)`, amount: d.amount, observedAt: d.observedAt };
  // Historique : motif = pourquoi le relevé le plus récent n'est ni actuel ni daté.
  const lastObs = [...obs].sort((a, b) => (a.observedAt < b.observedAt ? 1 : -1))[0];
  let motif = "point d'historique non attribuable à un vendeur";
  if (lastObs) {
    const f = freshness(lastObs.observedAt, today);
    const rej = rejectReason(lastObs, today, ALL);
    motif = f === "historique" ? `dernier relevé de ${ageDays(lastObs.observedAt, today).toFixed(1)} j > 30 j`
      : f === "futur" ? "dernier relevé daté dans le futur"
      : rej ? `dernier relevé non admissible : ${rej}`
      : f === "actuel" ? `relevé récent sans offre valide (${offers.map((o) => offerReason(o, today)).filter(Boolean)[0] ?? "aucune offre"})` : "relevé non retenu";
  } else if (offers.length) motif = `offre écartée : ${offers.map((o) => offerReason(o, today) ?? (offerTotal(o) === null ? "frais inconnus" : "?")).join(" ; ")}`;
  return { status: "historique", motif, amount: null, observedAt: lastObs?.observedAt ?? null };
}

export function modelStatus(m: ModelIn, today: Date) {
  // Capacité 0 = prix « à partir de » sans capacité : jamais une variante tarifée (le moteur l'écarte aussi).
  const rows = m.variants.filter((v) => !v.configId.endsWith("-0")).flatMap((v) => ["neuf", "reconditionne", "occasion"].map((c) => ({ v, c, r: variantStatus(v, c, today) })).filter((x) => x.r));
  if (!rows.length) return { status: "inconnu" as Status, motif: "aucune offre ni relevé", variants: [] as { key: string; status: Status; motif: string; amount: number | null; observedAt: string | null }[] };
  const variants = rows.map((x) => ({ key: `${x.v.configId}:${x.c}`, ...x.r! }));
  const best = [...variants].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))[0];
  return { status: best.status, motif: best.motif, variants };
}

// ---------- chargement ----------
function fromDb(historyFile: string): ModelIn[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const q = require("../../src/lib/queries") as typeof import("../../src/lib/queries");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getDb } = require("../../src/lib/db") as typeof import("../../src/lib/db");
  let obsRows: { config_id: string; data: string }[] = [];
  try { obsRows = getDb().prepare("SELECT config_id, data FROM price_observations").all() as typeof obsRows; } catch { /* sans relevés */ }
  const obsBy = new Map<string, PriceObservation[]>();
  for (const r of obsRows) obsBy.set(r.config_id, [...(obsBy.get(r.config_id) ?? []), JSON.parse(r.data)]);
  const history = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile, "utf8")) as Record<string, Record<string, { points: [string, number][] }>> : {};
  return q.catalogSummaries().map((s) => {
    const configs = q.configsFor(s.id);
    const ids = new Set(configs.map((c) => c.id));
    for (const k of [...obsBy.keys(), ...Object.keys(history)]) if (k.startsWith(`${s.id}-`) && /^\d+$/.test(k.slice(s.id.length + 1))) ids.add(k);
    return { id: s.id, name: s.name, variants: [...ids].map((id) => ({
      configId: id, offers: ((configs.find((c) => c.id === id)?.offers ?? []) as OfferLite[]), observations: obsBy.get(id) ?? [],
      historyDays: Object.values(history[id] ?? {}).flatMap((h) => h.points.map((p) => p[0])),
    })) };
  });
}
function fromFixture(file: string): ModelIn[] {
  const j = JSON.parse(fs.readFileSync(file, "utf8")) as { models: { id: string; name: string; configs: { id: string; offers: OfferLite[] }[] }[] };
  return j.models.map((m) => ({ id: m.id, name: m.name, variants: m.configs.map((c) => ({ configId: c.id, offers: c.offers ?? [], observations: [], historyDays: [] })) }));
}

if (process.argv[1]?.endsWith("reconcilier.ts")) {
  const dates = (arg("dates") ?? new Date().toISOString()).split(",").map((d) => new Date(d));
  const nom = arg("nom") ?? "base";
  const fixture = arg("catalogue");
  const models = fixture ? fromFixture(fixture) : fromDb(arg("historique") ?? path.join("data", "sources", "price-history.json"));
  const per = dates.map((d) => new Map(models.map((m) => [m.id, modelStatus(m, d)])));
  const count = (i: number) => Object.fromEntries(ORDER.map((s) => [s, [...per[i].values()].filter((x) => x.status === s).length]));
  const vcount = (i: number) => Object.fromEntries(ORDER.map((s) => [s, [...per[i].values()].flatMap((x) => x.variants).filter((v) => v.status === s).length]));
  // Motifs d'exclusion par offre, groupés (jour d'observation × vendeur × source), à la première date.
  const groups = new Map<string, Map<string, number>>();
  for (const m of models) for (const v of m.variants) for (const o of v.offers) {
    const g = `${o.checked_at.slice(0, 16)}Z · ${o.seller} · ${(o as { source?: string }).source ?? "?"}`;
    const r = offerReason(o, dates[0]) ?? (offerTotal(o) === null ? "retenue, livraison inconnue (actuel_frais)" : "retenue (actuel)");
    const gm = groups.get(g) ?? groups.set(g, new Map()).get(g)!;
    gm.set(r, (gm.get(r) ?? 0) + 1);
  }
  const L: string[] = [`# Réconciliation · ${nom}`, "", `Source : ${fixture ?? process.env.CATALOG_DB ?? "data/catalog.db"} · ${models.length} modèles publiés.`, ""];
  L.push("| Date (UTC) | " + ORDER.join(" | ") + " | variantes (" + ORDER.join(" / ") + ") |", "|---|" + ORDER.map(() => "---|").join("") + "---|");
  dates.forEach((d, i) => L.push(`| ${d.toISOString()} | ${ORDER.map((s) => count(i)[s]).join(" | ")} | ${ORDER.map((s) => vcount(i)[s]).join(" / ")} |`));
  L.push("", `## Motifs par groupe d'offres au ${dates[0].toISOString()}`, "", "| Relevé (UTC) · vendeur · source | Motifs (nombre d'offres) |", "|---|---|");
  for (const [g, m] of [...groups].sort()) L.push(`| ${g} | ${[...m].map(([r, n]) => `${r} : ${n}`).join(" ; ")} |`);
  for (let i = 1; i < dates.length; i++) {
    L.push("", `## Transitions ${dates[0].toISOString().slice(0, 16)} → ${dates[i].toISOString().slice(0, 16)} (par identifiant de modèle)`, "");
    const cells = new Map<string, string[]>();
    for (const m of models) { const k = `${per[0].get(m.id)!.status} → ${per[i].get(m.id)!.status}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(m.id); }
    L.push("| De → à | Modèles | Motif à l'arrivée (premier modèle de la case) | Identifiants |", "|---|---|---|---|");
    for (const [k, ids] of [...cells].sort((a, b) => b[1].length - a[1].length)) {
      const motifs = new Map<string, number>();
      for (const id of ids) { const mo = per[i].get(id)!.motif.replace(/\(\d+[.,]\d+ j\)|[\d.]+ h|[\d.]+ j/g, "…"); motifs.set(mo, (motifs.get(mo) ?? 0) + 1); }
      L.push(`| ${k} | ${ids.length} | ${[...motifs].map(([mo, n]) => `${mo} (${n})`).join(" ; ")} | ${k.startsWith("inconnu → inconnu") ? "(voir JSON)" : ids.join(", ")} |`);
    }
  }
  const out = arg("sortie");
  if (out) fs.writeFileSync(out, L.join("\n") + "\n"); else console.log(L.join("\n"));
  const js = arg("json");
  if (js) fs.writeFileSync(js, JSON.stringify({ nom, dates: dates.map((d) => d.toISOString()), models: models.map((m) => ({ id: m.id, name: m.name, etats: per.map((p) => p.get(m.id)) })) }, null, 1));
  dates.forEach((d, i) => console.log(`${nom} @ ${d.toISOString()} : ${ORDER.map((s) => `${s} ${count(i)[s]}`).join(" · ")}`));
}
