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

export function parseAnswers(p: Params): Answers | null {
  const parsed = parseBudget(one(p.budget));
  if (!parsed.ok) return null;
  const budget = parsed.value;
  const conditions = list(p.etat).filter((c): c is Condition => CONDITIONS.includes(c as Condition));
  const priorities = list(p.prio).filter((c): c is Priority => PRIORITIES.includes(c as Priority)).slice(0, 3);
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
    usages: list(p.usages).filter((u): u is UseCase => USES.includes(u as UseCase)),
    needWireless: one(p.sansfil) === "1",
    needWater: one(p.etanche) === "1",
    needDualSim: one(p.doublesim) === "1",
    sizeStrict: one(p.format) === "1" && !!one(p.taille),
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
  return q;
}

export function withPatch(a: Answers, patch: Partial<Answers>): string {
  return toParams({ ...a, ...patch }).toString();
}
