// Réponses du questionnaire ⇄ paramètres d'URL. Toutes les réponses vivent dans l'URL des
// résultats : modifier une réponse ne change que ce paramètre, les autres sont conservées.
import type { Answers, Condition, OsChoice, Priority, UseCase } from "./engine";
import { parseBudget } from "./money";

const CONDITIONS: Condition[] = ["neuf", "reconditionne", "occasion"];
const PRIORITIES: Priority[] = ["photo", "video", "autonomie", "fluidite", "jeux", "ecran", "une_main", "longevite", "resistance", "prix"];
const USES: UseCase[] = ["photo", "video", "jeux", "media", "travail", "appels"];

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined) => (one(v) ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const rangeOf = (v: string | undefined) => (["meilleur", "haut", "eco"] as const).find((r) => r === v);

export function parseAnswers(p: Params): Answers | null {
  const parsed = parseBudget(one(p.budget));
  if (!parsed.ok) return null;
  const budget = parsed.value;
  const conditions = list(p.etat).filter((c): c is Condition => CONDITIONS.includes(c as Condition));
  // Doublons d'un lien modifié à la main : la première occurrence garde son rang.
  const priorities = [...new Set(list(p.prio).filter((c): c is Priority => PRIORITIES.includes(c as Priority)))].slice(0, 3);
  // Les anciens liens « plutôt » deviennent des choix exclusifs.
  const explicit = one(p.os);
  const osRaw = explicit === "any" || !explicit ? one(p.ospref) : explicit;
  const os: OsChoice = osRaw === "ios" || osRaw === "android" ? osRaw : "any";
  const keep = Number(one(p.annees));
  const storage = Number(one(p.stockage));
  return {
    budget,
    conditions: conditions.length ? conditions : ["neuf", "reconditionne", "occasion"],
    ...(priorities.includes("photo") && one(p.zoom) === "1" ? { preferZoom: true } : {}),
    ...(priorities.includes("video") && one(p.ois) === "1" ? { preferOis: true } : {}),
    priorities: priorities.length ? priorities : ["prix"],
    os,
    keepYears: Number.isFinite(keep) && keep > 0 ? keep : null,
    minStorage: Number.isFinite(storage) && storage > 0 ? storage : null,
    esim: one(p.esim) === "1",
    need5g: one(p["5g"]) === "1",
    includeBrands: list(p.marques),
    excludeBrands: list(p.sauf),
    usage: (["leger", "moyen", "intensif"] as const).find((u) => u === one(p.usage)) ?? null,
    size: (["compact", "standard", "grand", "pliable"] as const).find((u) => u === one(p.taille)) ?? null,
    forWho: (["enfant", "senior"] as const).find((u) => u === one(p.pour)) ?? null,
    usages: [...new Set(list(p.usages).filter((u): u is UseCase => USES.includes(u as UseCase)))],
    needWireless: one(p.sansfil) === "1",
    needWater: one(p.etanche) === "1",
    needDualSim: one(p.doublesim) === "1",
    sizeStrict: one(p.format) === "1" && !!one(p.taille),
    // « Prix vérifiés uniquement » : absent des anciens liens (podium commun, prix datés compris).
    ...(one(p.prix) === "verifies" ? { verifiedOnly: true } : {}),
    // Anciens liens (sans « gamme ») : réglage automatique (préférence haut de gamme dès PREMIUM_AUTO_FROM €).
    ...(rangeOf(one(p.gamme)) ? { range: rangeOf(one(p.gamme)) } : {}),
  };
}

export function toParams(a: Answers): URLSearchParams {
  const q = new URLSearchParams();
  q.set("budget", String(a.budget));
  q.set("etat", a.conditions.join(","));
  q.set("prio", a.priorities.join(","));
  q.set("os", a.os);
  if (a.preferZoom && a.priorities.includes("photo")) q.set("zoom", "1");
  if (a.preferOis && a.priorities.includes("video")) q.set("ois", "1");
  if (a.keepYears) q.set("annees", String(a.keepYears));
  if (a.minStorage) q.set("stockage", String(a.minStorage));
  if (a.esim) q.set("esim", "1");
  if (a.need5g) q.set("5g", "1");
  if (a.includeBrands?.length) q.set("marques", a.includeBrands.join(","));
  if (a.excludeBrands?.length) q.set("sauf", a.excludeBrands.join(","));
  if (a.usage) q.set("usage", a.usage);
  if (a.size) q.set("taille", a.size);
  if (a.forWho) q.set("pour", a.forWho);
  if (a.usages?.length) q.set("usages", a.usages.join(","));
  if (a.needWireless) q.set("sansfil", "1");
  if (a.needWater) q.set("etanche", "1");
  if (a.needDualSim) q.set("doublesim", "1");
  if (a.sizeStrict && a.size) q.set("format", "1");
  if (a.range) q.set("gamme", a.range);
  if (a.verifiedOnly) q.set("prix", "verifies");
  return q;
}

export function withPatch(a: Answers, patch: Partial<Answers>): string {
  return toParams({ ...a, ...patch }).toString();
}

/**
 * Priorité choisie à un rang (0, 1 ou 2), sans perdre les autres réponses.
 * - Critère déjà choisi à un autre rang : les deux rangs sont échangés (aucun doublon, rien n'est perdu).
 * - null : le rang est retiré, seuls les rangs suivants remontent d'un cran.
 * - Rang au-delà de la liste : le critère est ajouté à la fin (au plus 3).
 * La priorité principale ne peut pas être retirée.
 */
export function setPriorityAt(list: Priority[], index: number, p: Priority | null): Priority[] {
  const out = list.slice(0, 3);
  if (p === null) return index === 0 || index >= out.length ? out : out.filter((_, i) => i !== index);
  const at = out.indexOf(p);
  if (at === index) return out;
  if (index >= out.length) return at >= 0 ? out : [...out, p].slice(0, 3);
  if (at >= 0) [out[at], out[index]] = [out[index], p];
  else out[index] = p;
  return out;
}

/** Coche ou décoche un usage, dans l'ordre du questionnaire. */
export function toggleUsage(list: UseCase[] | undefined, u: UseCase): UseCase[] {
  const cur = new Set(list ?? []);
  if (cur.has(u)) cur.delete(u); else cur.add(u);
  return USES.filter((x) => cur.has(x));
}
