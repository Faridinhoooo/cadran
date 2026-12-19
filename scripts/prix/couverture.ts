/**
 * Couverture tarifaire du catalogue publié (étape 3), file de renouvellement et lots de travail.
 *
 * Statut d'un modèle = son MEILLEUR statut disponible (compté une seule fois) :
 *   actuel     : au moins une offre récente validée (moteur vérifié : isFresh, 3 jours, coût total connu) ;
 *   date       : sinon, un dernier prix relevé admissible (> 3 j et ≤ 30 j, source approuvée, total connu) ;
 *   historique : sinon, un relevé plus ancien ou un point d'historique non attribuable (jamais affiché comme prix) ;
 *   inconnu    : aucun relevé exploitable.
 * Les variantes (capacité × état) sont détaillées à part.
 *
 * Usage : CATALOG_DB=… node --conditions=react-server --import tsx scripts/prix/couverture.ts --date=2026-12-19T12:00:00Z
 *         [--sortie=rapport.md] [--json=etat.json] [--lots=20] [--exporter]   (--exporter écrit la file et les lots)
 */
import fs from "node:fs";
import path from "node:path";
import * as q from "../../src/lib/queries";
import { isFresh, offerTotal, rangeEvidence, type OfferLite } from "../../src/lib/engine";
import { freshness, latestDated, renewLevel, type PriceObservation } from "../../src/lib/dated-prices";
import { GUIDE_BUDGETS } from "../../src/lib/budget-guide";
import { arg, flag, WORK } from "./lib";
import { campaignPlan, doneFor, legacyAttempts, type Attempt } from "./campagne";

const today = new Date(arg("date") ?? new Date().toISOString());
const lotSize = Number(arg("lots") ?? 20);
const ALL: ReadonlySet<string> = { has: () => true } as unknown as ReadonlySet<string>;
type Status = "actuel" | "actuel_frais" | "date" | "historique" | "inconnu";
const ORDER: Status[] = ["actuel", "actuel_frais", "date", "historique", "inconnu"];

const summaries = q.catalogSummaries();
const pub = q.publicationSecurity();
let obsRows: { config_id: string; data: string }[] = [];
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getDb } = require("../../src/lib/db") as typeof import("../../src/lib/db");
  obsRows = getDb().prepare("SELECT config_id, data FROM price_observations").all() as typeof obsRows;
} catch { /* base sans relevés */ }
const obsBy = new Map<string, PriceObservation[]>();
for (const r of obsRows) obsBy.set(r.config_id, [...(obsBy.get(r.config_id) ?? []), JSON.parse(r.data)]);
const history = JSON.parse(fs.readFileSync(path.join("data", "sources", "price-history.json"), "utf8")) as Record<string, Record<string, { points: [string, number][] }>>;

interface VariantRow { configId: string; storage: number; condition: string; status: Status; amount: number | null; observedAt: string | null; sellers: number; renew: string }
interface ModelRow { id: string; name: string; brand: string; os: string; release: string | null; gamme: string; status: Status; best: number | null; ageDays: number | null; sellers: number; variants: VariantRow[]; capacites: number[] }

const rowsOut: ModelRow[] = [];
const startPriceModels = new Set<string>();
for (const s of summaries) {
  const configs = q.configsFor(s.id);
  const variants: VariantRow[] = [];
  const cfgIds = new Set(configs.map((c) => c.id));
  for (const k of obsBy.keys()) if (k.startsWith(`${s.id}-`) && /^\d+$/.test(k.slice(s.id.length + 1))) cfgIds.add(k);
  for (const k of Object.keys(history)) if (k.startsWith(`${s.id}-`) && /^\d+$/.test(k.slice(s.id.length + 1))) cfgIds.add(k);
  // Capacité 0 = prix « à partir de » sans capacité (ex. Google Store) : jamais une variante tarifée (le moteur l'écarte aussi).
  for (const id of [...cfgIds]) if (id.endsWith("-0")) { cfgIds.delete(id); startPriceModels.add(s.id); }
  for (const cfgId of cfgIds) {
    const cfg = configs.find((c) => c.id === cfgId);
    const offers = (cfg?.offers ?? []) as OfferLite[];
    const obs = obsBy.get(cfgId) ?? [];
    for (const cond of ["neuf", "reconditionne", "occasion"] as const) {
      const fresh = offers.filter((o) => o.condition === cond && isFresh(o, today) && offerTotal(o) !== null);
      const condObs = obs.filter((o) => o.condition === cond);
      const hist = history[cfgId]?.[cond]?.points ?? [];
      if (!fresh.length && !condObs.length && !hist.length && !offers.some((o) => o.condition === cond)) continue;
      let status: Status = "inconnu", amount: number | null = null, observedAt: string | null = null;
      const freshNoTotal = offers.filter((o) => o.condition === cond && isFresh(o, today) && offerTotal(o) === null);
      if (!fresh.length && freshNoTotal.length) {
        status = "actuel_frais";
        const b = freshNoTotal.map((o) => ({ t: o.price + (o.mandatory_fees ?? 0), d: o.checked_at })).sort((a, b) => a.t - b.t)[0];
        amount = b.t; observedAt = b.d;
      } else if (fresh.length) {
        status = "actuel";
        const b = fresh.map((o) => ({ t: offerTotal(o)!, d: o.checked_at })).sort((a, b) => a.t - b.t)[0];
        amount = b.t; observedAt = b.d;
      } else {
        const d = latestDated(condObs, today, ALL);
        if (d) { status = "date"; amount = d.amount; observedAt = d.observedAt; }
        else if (condObs.length || hist.length || offers.some((o) => o.condition === cond)) {
          status = "historique";
          const last = [...condObs.map((o) => o.observedAt), ...hist.map((p) => `${p[0]}T00:00:00.000Z`), ...offers.filter((o) => o.condition === cond).map((o) => o.checked_at)].sort().pop() ?? null;
          observedAt = last;
        }
      }
      const sellers = new Set([...fresh.map((o) => o.seller), ...condObs.filter((o) => freshness(o.observedAt, today) !== "historique").map((o) => o.seller)]).size;
      const latestObs = condObs.map((o) => o.observedAt).sort().pop();
      variants.push({ configId: cfgId, storage: Number(cfgId.slice(s.id.length + 1)), condition: cond, status, amount, observedAt, sellers, renew: status === "actuel" ? "aucun" : latestObs ? renewLevel(latestObs, today) : "aucun_releve" });
    }
  }
  const status = variants.length ? variants.map((v) => v.status).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0] : "inconnu";
  const priced = variants.filter((v) => v.status === status && v.amount !== null);
  const best = priced.length ? Math.min(...priced.map((v) => v.amount!)) : null;
  const age = priced.length ? Math.min(...priced.map((v) => (today.getTime() - Date.parse(v.observedAt!)) / 864e5)) : null;
  const sp = q.specsFor(s.id);
  const gamme = rangeEvidence({ specs: q.specMap(sp), measured: q.specMap(sp, "mesure"), support: q.displaySupportFor(s.id, pub) }, today).level;
  rowsOut.push({
    id: s.id, name: s.name, brand: s.brand_name, os: s.os ?? "?", release: s.release_date, gamme, status, best,
    ageDays: age === null ? null : Math.round(age * 10) / 10, sellers: Math.max(0, ...variants.filter((v) => v.status === status).map((v) => v.sellers)), variants, capacites: configs.map((c) => c.storage_gb),
  });
}

// ── Synthèse ──
const count = (f: (m: ModelRow) => boolean) => rowsOut.filter(f).length;
const by = (key: (m: ModelRow) => string) => {
  const g = new Map<string, Record<Status, number>>();
  for (const m of rowsOut) {
    const k = key(m);
    const r = g.get(k) ?? { actuel: 0, actuel_frais: 0, date: 0, historique: 0, inconnu: 0 };
    r[m.status]++; g.set(k, r);
  }
  return [...g.entries()].sort();
};
const band = (m: ModelRow) => m.best === null ? "sans prix" : m.best < 200 ? "< 200 €" : m.best < 400 ? "200–399 €" : m.best < 600 ? "400–599 €" : m.best < 1000 ? "600–999 €" : "≥ 1 000 €";
const variantsAll = rowsOut.flatMap((m) => m.variants);
const vcount = (s: Status) => variantsAll.filter((v) => v.status === s).length;

// Recherches (budget guide × système, neuf) : nombre de modèles tarifés (actuel ou daté) dans le budget.
const searches: { budget: number; os: string; actuel: number; avecDates: number }[] = [];
for (const b of GUIDE_BUDGETS) for (const os of ["android", "ios", "any"]) {
  const ok = (m: ModelRow, st: Status[]) => (os === "any" || m.os === os) && m.variants.some((v) => v.condition === "neuf" && st.includes(v.status) && v.amount !== null && v.amount <= b);
  searches.push({ budget: b, os, actuel: count((m) => ok(m, ["actuel"])), avecDates: count((m) => ok(m, ["actuel", "date"])) });
}
const thin = searches.filter((x) => x.avecDates < 3);

// Liste priorisée à vérifier : modèles sans prix actuel ni daté ; d'abord ceux qui comblent une recherche sans 3 choix
// (même système), puis les plus récents.
const thinOs = new Set(thin.map((x) => x.os));
const todo = rowsOut.filter((m) => m.status === "historique" || m.status === "inconnu")
  .map((m) => ({ m, score: (thinOs.has(m.os) || thinOs.has("any") ? 2 : 0) + (m.release && m.release >= "2025-01" ? 1 : 0) }))
  .sort((a, b) => b.score - a.score || (b.m.release ?? "").localeCompare(a.m.release ?? "") || a.m.name.localeCompare(b.m.name))
  .map((x) => x.m);
const renew = rowsOut.flatMap((m) => m.variants.filter((v) => v.renew === "a_renouveler" || v.renew === "prioritaire" || v.renew === "hors_delai").map((v) => ({ m, v })));

const md: string[] = [
  `# Couverture tarifaire du catalogue publié (${today.toISOString().slice(0, 16)}Z)`, "",
  `Base : \`${process.env.CATALOG_DB ?? "data/catalog.db"}\`. ${rowsOut.length} modèles publiés. Chaque modèle est compté une fois, selon son meilleur statut.`, "",
  "| Statut | Modèles | Variantes (capacité × état) |", "|---|---|---|",
  ...ORDER.map((s) => `| ${s} | ${count((m) => m.status === s)} | ${vcount(s)} |`), "",
  "## Par système", "", "| Système | actuel | actuel, frais à vérifier | daté | historique | inconnu |", "|---|---|---|---|---|---|",
  ...by((m) => m.os).map(([k, r]) => `| ${k} | ${r.actuel} | ${r.actuel_frais} | ${r.date} | ${r.historique} | ${r.inconnu} |`), "",
  "## Par gamme (preuves)", "", "| Gamme | actuel | actuel, frais à vérifier | daté | historique | inconnu |", "|---|---|---|---|---|---|",
  ...by((m) => m.gamme).map(([k, r]) => `| ${k} | ${r.actuel} | ${r.actuel_frais} | ${r.date} | ${r.historique} | ${r.inconnu} |`), "",
  "## Par tranche de budget (meilleur prix du statut retenu)", "", "| Tranche | actuel | actuel, frais à vérifier | daté | historique | inconnu |", "|---|---|---|---|---|---|",
  ...by(band).map(([k, r]) => `| ${k} | ${r.actuel} | ${r.actuel_frais} | ${r.date} | ${r.historique} | ${r.inconnu} |`), "",
  "## Par état (variantes)", "", "| État | actuel | actuel, frais à vérifier | daté | historique | inconnu |", "|---|---|---|---|---|---|",
  ...["neuf", "reconditionne", "occasion"].map((c) => `| ${c} | ${ORDER.map((s) => variantsAll.filter((v) => v.condition === c && v.status === s).length).join(" | ")} |`), "",
  "## Vendeurs et ancienneté", "",
  `- Modèles tarifés (actuel ou daté) avec 1 vendeur : ${count((m) => (m.status === "actuel" || m.status === "date") && m.sellers <= 1)} ; 2 vendeurs ou plus : ${count((m) => (m.status === "actuel" || m.status === "date") && m.sellers >= 2)}.`,
  `- Ancienneté du prix retenu (modèles datés) : ${rowsOut.filter((m) => m.status === "date").map((m) => m.ageDays!).sort((a, b) => a - b).map((x) => `${x} j`).join(", ") || "—"}.`, "",
  "## Recherches sans trois choix (neuf, budgets du guide)", "", "| Budget | Système | Modèles à prix actuel | Avec prix datés |", "|---|---|---|---|",
  ...searches.map((x) => `| ${x.budget} € | ${x.os} | ${x.actuel}${x.actuel < 3 ? " ⚠" : ""} | ${x.avecDates}${x.avecDates < 3 ? " ⚠" : ""} |`), "",
  `## Références à vérifier en priorité (${todo.length} modèles sans prix actuel ni daté)`, "",
  ...todo.slice(0, 60).map((m, i) => `${i + 1}. ${m.name} (${m.brand}, ${m.os}${m.release ? `, ${m.release}` : ""}) — ${m.status}${m.variants.length ? ` · variantes : ${m.variants.map((v) => `${v.storage} Go ${v.condition}`).join(", ")}` : m.capacites.length ? ` · aucun relevé de prix (capacités connues : ${m.capacites.join(", ")} Go)` : " · aucune capacité au catalogue : prix non rattachable"}`),
  todo.length > 60 ? `… et ${todo.length - 60} autres (export complet : data/prix-import/lots.json).` : "", "",
  `## File de renouvellement (${renew.length} variantes)`, "",
  ...renew.slice(0, 40).map(({ m, v }) => `- ${m.name} ${v.storage} Go ${v.condition} : ${v.renew} (dernier relevé ${v.observedAt?.slice(0, 10) ?? "—"})`),
];
const out = arg("sortie");
if (out) { fs.writeFileSync(out, md.join("\n")); console.log(`Rapport : ${path.resolve(out)}`); }
const json = arg("json");
if (json) fs.writeFileSync(json, JSON.stringify({ date: today.toISOString(), models: rowsOut }, null, 1));
console.log(ORDER.map((s) => `${s} ${count((m) => m.status === s)}`).join(" · "), `(sur ${rowsOut.length} modèles) ; variantes : ${ORDER.map((s) => `${s} ${vcount(s)}`).join(" · ")}`);

// Simulation d'une campagne (étape 3 bis) : rien n'est écrit, rien n'est programmé.
if (flag("campagne")) {
  const progFile = path.join(WORK, "progression.json");
  const prog = fs.existsSync(progFile) ? JSON.parse(fs.readFileSync(progFile, "utf8")) as { faits: Record<string, string> } : { faits: {} };
  // --source=… : progression de CETTE source seulement (une absence ailleurs ne bloque pas une nouvelle enseigne).
  const attFile = path.join(WORK, "tentatives.json");
  const attempts: Attempt[] = [...legacyAttempts(prog.faits), ...(fs.existsSync(attFile) ? (JSON.parse(fs.readFileSync(attFile, "utf8")) as { tentatives: Attempt[] }).tentatives : [])];
  const src = arg("source");
  const plan = campaignPlan(rowsOut, src ? doneFor(src, attempts) : prog.faits, today, { reexamineAfterDays: Number(arg("reexaminer-apres") ?? 14), force: flag("reexaminer") });
  if (src) console.log(`Source ${src} : ${attempts.filter((t) => t.source === src).length} tentative(s) déjà enregistrée(s).`);
  const by = new Map<string, number>();
  for (const it of plan.items) by.set(it.motif, (by.get(it.motif) ?? 0) + 1);
  console.log(`Campagne simulée au ${today.toISOString().slice(0, 16)}Z : ${plan.items.length} modèle(s) à traiter (${[...by].map(([k, n]) => `${k} ${n}`).join(" · ")}) ; ${plan.skipped.length} examiné(s) récemment, non repris.`);
  const cj = arg("campagne-json");
  if (cj) fs.writeFileSync(cj, JSON.stringify({ date: today.toISOString(), ...plan }, null, 1));
}

if (flag("exporter")) {
  fs.mkdirSync(WORK, { recursive: true });
  // File de renouvellement exportable (CSV) : variantes dont le relevé vieillit, puis modèles sans relevé.
  const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  const lines = ["priorite;modele;nom;capacite_go;etat;statut;dernier_releve;niveau"];
  for (const { m, v } of renew.sort((a, b) => (a.v.renew === "prioritaire" ? 0 : 1) - (b.v.renew === "prioritaire" ? 0 : 1))) lines.push([v.renew === "prioritaire" ? 1 : 2, m.id, esc(m.name), v.storage, v.condition, v.status, v.observedAt?.slice(0, 10) ?? "", v.renew].join(";"));
  for (const m of todo) lines.push([3, m.id, esc(m.name), "", "", m.status, "", "sans_prix"].join(";"));
  fs.writeFileSync(path.join(WORK, "file-renouvellement.csv"), lines.join("\n") + "\n");
  // Lots de N modèles distincts (variantes regroupées), avec progression conservée pour reprise sans doublon.
  const progFile = path.join(WORK, "progression.json");
  const prog = fs.existsSync(progFile) ? JSON.parse(fs.readFileSync(progFile, "utf8")) as { faits: Record<string, string> } : { faits: {} };
  const remaining = todo.filter((m) => !prog.faits[m.id]);
  const lots = [];
  for (let i = 0; i < remaining.length; i += lotSize) lots.push({ lot: `lot-${String(lots.length + 1).padStart(2, "0")}`, modeles: remaining.slice(i, i + lotSize).map((m) => ({ id: m.id, nom: m.name, marque: m.brand, os: m.os, variantes: m.variants.map((v) => `${v.storage} Go ${v.condition}`) })) });
  fs.writeFileSync(path.join(WORK, "lots.json"), JSON.stringify({ date: today.toISOString(), taille: lotSize, dejaTraites: Object.keys(prog.faits).length, lots }, null, 1) + "\n");
  if (!fs.existsSync(progFile)) fs.writeFileSync(progFile, JSON.stringify(prog, null, 1) + "\n");
  console.log(`File : data/prix-import/file-renouvellement.csv · ${lots.length} lot(s) de ${lotSize} : data/prix-import/lots.json`);
}
