/**
 * Outils communs des relevés de prix (étape 3) : lecture et écriture du registre des relevés, contrôles automatiques,
 * fusion sans doublon, sauvegarde et retour arrière, journal des erreurs.
 *
 * Fichiers :
 *  - data/sources/releves-prix.json     : relevés conservés (ajout seulement ; jamais d'écrasement ni de suppression) ;
 *  - data/sources/sources-prix.json     : sources et statut de réutilisation ;
 *  - data/prix-import/sauvegardes/      : copie du registre avant chaque écriture (retour arrière : --annuler) ;
 *  - data/prix-import/journal-*.csv     : lignes refusées et raisons ;
 *  - data/prix-import/en-attente.json   : lignes ambiguës, à revoir par une personne.
 */
import fs from "node:fs";
import path from "node:path";
import type { PriceObservation, PriceSource } from "../../src/lib/dated-prices";

export const ROOT = process.cwd();
export const STORE = path.join(ROOT, "data", "sources", "releves-prix.json");
export const SOURCES = path.join(ROOT, "data", "sources", "sources-prix.json");
export const WORK = path.join(ROOT, "data", "prix-import");

export interface Store { _about: string; observations: PriceObservation[] }
const ABOUT = "Relevés de prix réels, datés à l'instant du constat (observedAt), jamais à la date d'import. Ajout seulement : un relevé n'est jamais modifié ni supprimé ; un relevé plus récent du même vendeur le remplace dans les calculs. Écrit par scripts/prix (simulation par défaut, --valider pour écrire).";

export function readStore(file = STORE): Store {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Store) : { _about: ABOUT, observations: [] };
}

export function readSources(file = SOURCES): PriceSource[] {
  return (JSON.parse(fs.readFileSync(file, "utf8")) as { sources: PriceSource[] }).sources;
}
export const approvedIds = (sources: PriceSource[]) => new Set(sources.filter((s) => s.reuse === "approuvee").map((s) => s.id));

const CONDITIONS = new Set(["neuf", "reconditionne", "occasion"]);
const STOCKS = new Set(["en_stock", "rupture", "inconnu"]);
const TYPES = new Set(["comptant", "conditionnel", "reprise", "forfait", "coupon"]);
const METHODS = new Set(["collecteur", "api", "flux", "manuel", "historique"]);

export interface Check { ok: boolean; errors: string[]; pending: string[] }

/**
 * Contrôles automatiques d'un relevé. errors = refus (journalisé) ; pending = ambigu (mis en attente de revue humaine).
 * knownModels / knownConfigs : catalogue local (une variante inconnue n'est jamais devinée).
 */
export function checkObservation(o: PriceObservation, ctx: { sources: PriceSource[]; knownModels?: Set<string>; knownConfigs?: Set<string>; now: Date; peers?: PriceObservation[] }): Check {
  const errors: string[] = [], pending: string[] = [];
  const req = (k: keyof PriceObservation) => { if (o[k] === undefined || o[k] === "") errors.push(`champ manquant : ${k}`); };
  (["id", "modelId", "storageGb", "condition", "seller", "url", "country", "currency", "price", "stock", "offerType", "observedAt", "importedAt", "method", "sourceId", "proof", "variantCheck"] as const).forEach(req);
  if (errors.length) return { ok: false, errors, pending };
  if (!CONDITIONS.has(o.condition)) errors.push(`état inconnu : ${o.condition}`);
  if (!STOCKS.has(o.stock)) errors.push(`stock inconnu : ${o.stock}`);
  if (!TYPES.has(o.offerType)) errors.push(`type de prix inconnu : ${o.offerType}`);
  if (!METHODS.has(o.method)) errors.push(`méthode inconnue : ${o.method}`);
  if (!(typeof o.price === "number" && o.price > 0 && o.price < 10000)) errors.push(`prix invalide : ${o.price}`);
  if (!(Number.isInteger(o.storageGb) && o.storageGb > 0)) errors.push(`capacité invalide : ${o.storageGb}`);
  for (const k of ["shipping", "mandatoryFees"] as const) if (o[k] !== null && !(typeof o[k] === "number" && o[k]! >= 0)) errors.push(`${k} invalide (null = inconnu, jamais vide)`);
  if (o.currency !== "EUR") errors.push(`devise ${o.currency} : seuls les prix en euros sont comparés`);
  if (o.country !== "FR") errors.push(`pays ${o.country} : seules les offres françaises sont retenues`);
  if (!/^https:\/\/[^\s]+$/.test(o.url)) errors.push("URL précise https absente");
  if (/[?&](token|key|apikey|api_key|sig|signature|auth|session|sid)=/i.test(o.url)) errors.push("URL contenant un identifiant ou un jeton : refusée");
  const t = Date.parse(o.observedAt);
  if (!Number.isFinite(t) || new Date(t).toISOString() !== o.observedAt) errors.push(`date d'observation non ISO : ${o.observedAt}`);
  else if (t > ctx.now.getTime() + 3600e3) errors.push("date d'observation dans le futur (antidatage ou erreur)");
  if (Number.isFinite(Date.parse(o.importedAt)) && Number.isFinite(t) && Date.parse(o.importedAt) + 60e3 < t) errors.push("date d'import antérieure à l'observation");
  const src = ctx.sources.find((s) => s.id === o.sourceId);
  if (!src) errors.push(`source inconnue : ${o.sourceId}`);
  else if (src.reuse === "refusee") errors.push(`source refusée : ${o.sourceId}`);
  else if (src.reuse === "en_attente") pending.push(`source en attente de validation humaine : ${o.sourceId}`);
  if (ctx.knownModels && !ctx.knownModels.has(o.modelId)) pending.push(`modèle absent du catalogue local : ${o.modelId}`);
  else if (ctx.knownConfigs && !ctx.knownConfigs.has(`${o.modelId}-${o.storageGb}`)) pending.push(`capacité ${o.storageGb} Go inconnue pour ${o.modelId} (jamais extrapolée)`);
  if (o.variantCheck !== "ok") pending.push("variante incertaine (capacité ou état à confirmer)");
  if (o.offerType !== "comptant" || o.conditions) pending.push("prix conditionnel, reprise, forfait ou coupon : conservé, jamais comparé au prix comptant");
  // Écart fort avec les autres relevés de la même variante et du même état : à revoir (erreur de saisie ou de variante).
  const peers = (ctx.peers ?? []).filter((p) => p.modelId === o.modelId && p.storageGb === o.storageGb && p.condition === o.condition && p.id !== o.id);
  if (peers.length) {
    const med = peers.map((p) => p.price).sort((a, b) => a - b)[Math.floor(peers.length / 2)];
    if (o.price < med * 0.5 || o.price > med * 1.8) pending.push(`prix très éloigné des autres relevés de la variante (${o.price} € contre ${med} € médian)`);
  }
  return { ok: !errors.length, errors, pending };
}

/** Ajoute les relevés nouveaux (id inconnu). Un id existant n'est jamais modifié. */
export function mergeObservations(store: Store, incoming: PriceObservation[]): { added: PriceObservation[]; duplicates: number } {
  const ids = new Set(store.observations.map((o) => o.id));
  const added: PriceObservation[] = [];
  let duplicates = 0;
  for (const o of incoming) {
    if (ids.has(o.id)) { duplicates++; continue; }
    ids.add(o.id); added.push(o);
  }
  return { added, duplicates };
}

/** Écrit le registre (trié, une ligne par relevé : diff lisible) après une sauvegarde horodatée. */
export function writeStore(store: Store, file = STORE): string | null {
  let backup: string | null = null;
  if (fs.existsSync(file)) {
    const dir = path.join(WORK, "sauvegardes");
    fs.mkdirSync(dir, { recursive: true });
    backup = path.join(dir, `releves-prix-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    fs.copyFileSync(file, backup);
  }
  const obs = [...store.observations].sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(file, `{\n "_about": ${JSON.stringify(store._about || ABOUT)},\n "observations": [\n${obs.map((o) => `  ${JSON.stringify(o)}`).join(",\n")}\n ]\n}\n`);
  return backup;
}

/** Retour arrière : restaure la dernière sauvegarde du registre. */
export function rollback(file = STORE): string | null {
  const dir = path.join(WORK, "sauvegardes");
  if (!fs.existsSync(dir)) return null;
  const last = fs.readdirSync(dir).filter((f) => f.startsWith("releves-prix-")).sort().pop();
  if (!last) return null;
  fs.copyFileSync(path.join(dir, last), file);
  fs.renameSync(path.join(dir, last), path.join(dir, `restauree-${last}`));
  return last;
}

/** Journal CSV des lignes refusées ou en attente (aucun secret : les URL à jeton sont refusées avant). */
export function writeJournal(name: string, rows: { id: string; statut: string; raisons: string[] }[]): string {
  fs.mkdirSync(WORK, { recursive: true });
  const f = path.join(WORK, `journal-${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`);
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  fs.writeFileSync(f, ["id;statut;raisons", ...rows.map((r) => [esc(r.id), r.statut, esc(r.raisons.join(" | "))].join(";"))].join("\n") + "\n");
  return f;
}

export function writePending(rows: { observation: PriceObservation; raisons: string[] }[]) {
  fs.mkdirSync(WORK, { recursive: true });
  const f = path.join(WORK, "en-attente.json");
  const prev = fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as { observation: PriceObservation; raisons: string[] }[]) : [];
  const ids = new Set(prev.map((p) => p.observation.id));
  fs.writeFileSync(f, JSON.stringify([...prev, ...rows.filter((r) => !ids.has(r.observation.id))], null, 1) + "\n");
  return f;
}

export const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
export const flag = (k: string) => process.argv.includes(`--${k}`);
