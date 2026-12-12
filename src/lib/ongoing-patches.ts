// Règle « correctifs en cours » : listes officielles des appareils qui reçoivent encore les correctifs de sécurité
// (data/sources/correctifs-en-cours.json). Lecture partagée par la règle de publication et par l'affichage.
import fs from "node:fs";
import path from "node:path";

export interface OngoingPatch {
  maker: string;
  /** « dernier correctif reçu : iOS 27.2.1 » ou « listé par Samsung parmi les modèles à correctifs mensuels ». */
  label: string;
  short: string;
  /** Date de la preuve : dernière mise à jour (Apple) ou relecture de la liste (Samsung). */
  date: string;
  /** La date est celle d'une relecture de liste (et non d'une mise à jour publiée). */
  listRead: boolean;
  maxAgeDays: number;
  url: string;
}

interface File {
  maxAgeDays: number;
  fabricants: { fabricant: string; date: string; url: string; groupes: { libelle: string; court: string; modeles: string[] }[] }[];
}

export function readOngoingPatches(root = process.cwd()): Map<string, OngoingPatch> {
  const f = path.join(root, "data", "sources", "correctifs-en-cours.json");
  const out = new Map<string, OngoingPatch>();
  if (!fs.existsSync(f)) return out;
  const j = JSON.parse(fs.readFileSync(f, "utf8")) as File;
  for (const m of j.fabricants)
    for (const g of m.groupes)
      for (const id of g.modeles)
        out.set(id, { maker: m.fabricant, label: g.libelle, short: g.court, date: m.date, listRead: m.fabricant !== "Apple", maxAgeDays: j.maxAgeDays, url: m.url });
  return out;
}

/** Date limite de validité de la preuve (date + maxAgeDays). */
export function patchValidUntil(p: Pick<OngoingPatch, "date" | "maxAgeDays">): string {
  return new Date(Date.parse(p.date) + p.maxAgeDays * 864e5).toISOString().slice(0, 10);
}
