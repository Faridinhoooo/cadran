// Historique des prix relevés, par capacité et par état (neuf / reconditionné).
//
// La base SQLite est reconstruite à chaque déploiement : l'historique vit donc dans un fichier versionné,
// data/sources/price-history.json, complété chaque jour par scripts/price-history.ts (workflow GitHub
// « Actualisation quotidienne des prix »). Seuls les changements de prix sont stockés, avec la date du dernier
// relevé : entre deux points, le prix est resté identique.
//
// Le prix enregistré est celui affiché partout sur le site (src/lib/price.ts) : coût total si les frais sont
// connus, sinon prix affiché. Rien n'est extrapolé : sans relevé, pas de point.
import fs from "node:fs";
import path from "node:path";

export type HistCondition = "neuf" | "reconditionne";
export type Point = [date: string, amount: number];

export interface Series {
  /** Changements de prix, par date croissante (AAAA-MM-JJ). */
  points: Point[];
  /** Dernier jour où ce prix a été relevé. */
  last: string;
}

export type History = Record<string, Partial<Record<HistCondition, Series>>>;

export const HISTORY_FILE = path.join("data", "sources", "price-history.json");

let cache: { at: number; h: History } | null = null;

export function loadHistory(file = path.join(process.cwd(), HISTORY_FILE)): History {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.h;
  let h: History = {};
  try {
    h = JSON.parse(fs.readFileSync(file, "utf8")) as History;
  } catch {
    /* pas encore d'historique */
  }
  cache = { at: Date.now(), h };
  return h;
}

/** Ajoute le relevé du jour (même jour : la valeur la plus basse est gardée). Renvoie true si la série change. */
export function record(h: History, configId: string, cond: HistCondition, date: string, amount: number): boolean {
  const amt = Math.round(amount * 100) / 100;
  const cfg = (h[configId] ??= {});
  const s = cfg[cond];
  if (!s) {
    cfg[cond] = { points: [[date, amt]], last: date };
    return true;
  }
  if (date < s.last) return false; // relevé plus ancien que le dernier connu : ignoré
  const lastPoint = s.points[s.points.length - 1];
  if (date === s.last) {
    // Jour déjà relevé : seul un prix plus bas remplace le prix du jour.
    if (amt >= lastPoint[1]) return false;
    if (lastPoint[0] === date) {
      lastPoint[1] = amt;
      // Le point du jour peut redevenir égal au précédent : on le fusionne.
      const prev = s.points[s.points.length - 2];
      if (prev && prev[1] === amt) s.points.pop();
    } else s.points.push([date, amt]);
    return true;
  }
  s.last = date;
  if (lastPoint[1] !== amt) s.points.push([date, amt]);
  return true;
}

export interface HistoryStats {
  /** Premier relevé. */
  since: string;
  /** Dernier relevé. */
  last: string;
  /** Nombre de jours couverts (du premier au dernier relevé). */
  days: number;
  current: number;
  lowest: number;
  lowestDate: string;
  highest: number;
  /** Le prix actuel est-il le plus bas relevé ? */
  atLowest: boolean;
  /** Variation depuis le premier relevé. */
  change: number;
}

const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function stats(s: Series): HistoryStats {
  const pts = s.points;
  let lowest = pts[0];
  let highest = pts[0][1];
  for (const p of pts) {
    if (p[1] <= lowest[1]) lowest = p;
    highest = Math.max(highest, p[1]);
  }
  const current = pts[pts.length - 1][1];
  return {
    since: pts[0][0], last: s.last, days: dayDiff(pts[0][0], s.last), current,
    lowest: lowest[1], lowestDate: lowest[0], highest, atLowest: current <= lowest[1], change: Math.round((current - pts[0][1]) * 100) / 100,
  };
}

/** Durée minimale d'historique avant d'afficher une courbe et un conseil. */
export const MIN_HISTORY_DAYS = 14;

/**
 * Au-delà de ce délai sans relevé (même durée que l'ancienneté maximale d'une offre, catalog-policy.json), le dernier
 * point n'est plus un prix actuel : il est présenté comme « dernier prix relevé », daté, jamais comme le prix du jour.
 */
export const HISTORY_STALE_DAYS = 3;

export function isStale(last: string, today: Date = new Date()): boolean {
  return dayDiff(last, today.toISOString().slice(0, 10)) > HISTORY_STALE_DAYS;
}
