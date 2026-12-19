// Étape 3 · §0.1 : rejoue les 27 profils distincts de l'audit d'origine (P01–P28, P22 = témoin rejoué de P01)
// sur le catalogue figé au 19-12-2026, avec le moteur courant. Aucun gagnant codé en dur.
// Usage : npx tsx scripts/diagnostic/audit27.ts [--sortie=fichier.md] [--catalogue=fichier.json] [--date=ISO]
import fs from "node:fs";
import path from "node:path";
import { parseAnswers } from "../../src/lib/answers";
import { offerTotal, rangeEvidence, rangeMode, topChoices, type Answers } from "../../src/lib/engine";
import { explainChoices } from "../../src/lib/explain";
import { renderTrace, trace, type Model } from "./trace";

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const catalogPath = arg("catalogue") ?? path.join(__dirname, "../../tests/fixtures/classement/catalogue-2026-12-19.json");
const today = new Date(arg("date") ?? "2026-12-19T12:00:00Z");
const models = (JSON.parse(fs.readFileSync(catalogPath, "utf8")) as { models: Model[] }).models;

/**
 * Profils de l'audit (Audit-PickJust.md, « Journal des passages »). Valeurs par défaut de l'audit :
 * régulier (moyen), neuf, usage photo, priorité photo, sans format, Android, aucune exigence.
 * Podium observé en ligne par l'auditeur (« ? » = piste sans prix).
 */
export const AUDIT: { id: string; q: string; note: string; audit: string }[] = [
  { id: "P01", q: "budget=400", note: "Témoin", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A17 199 · Galaxy A27 5G 329" },
  { id: "P02", q: "budget=400&usages=video", note: "Q3 filmer", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A27 5G 329 · Galaxy A17 199" },
  { id: "P03", q: "budget=400&prio=video&usages=photo", note: "Q4 vidéo", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A27 5G 329 · Galaxy A17 199" },
  { id: "P04", q: "budget=400&usage=intensif", note: "Q1 intensif", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A27 5G 329 · Galaxy A17 199" },
  { id: "P05", q: "budget=400&taille=compact", note: "Q5 compact", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A17 199 · Galaxy A27 5G 329" },
  { id: "P06", q: "budget=400&etat=reconditionne", note: "Q2 reconditionné pro", audit: "Pixel 7 219,98 · Galaxy S23 289,98 · Galaxy S23 FE 289,98" },
  { id: "P07", q: "budget=400&os=ios", note: "Q6 iPhone", audit: "iPhone 14 Pro ? · iPhone 14 Pro Max ? · iPhone 13 Pro ?" },
  { id: "P08", q: "budget=400&5g=1", note: "Q7 5G", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A27 5G 329 · Moto G77 274" },
  { id: "P09", q: "budget=400&taille=compact&format=1", note: "Q5 compact, format exigé", audit: "Pixel 7a ? · Sony Xperia 10 VII ? · Pixel 6a ?" },
  { id: "P10", q: "budget=50&usage=leger&usages=appels&prio=prix&os=any", note: "léger, appels, prix, ouvert", audit: "POCO C95 Pro ? · realme Note 50 ? · POCO C81 Pro ?" },
  { id: "P11", q: "budget=150&usage=leger&usages=appels&prio=prix", note: "léger, appels, prix", audit: "REDMI A7 Pro 146,89 · — · —" },
  { id: "P12", q: "budget=200&usages=media&prio=autonomie", note: "médias, autonomie", audit: "REDMI A7 Pro 146,89 · REDMI 15C 169,99 · Moto g06 159" },
  { id: "P13", q: "budget=300&usage=intensif&usages=jeux&prio=jeux,fluidite,autonomie&taille=grand", note: "intensif, jeu › fluidité › autonomie, grand", audit: "REDMI 15 5G 229 · Moto G77 274 · REDMI Note 15 208,89" },
  { id: "P14", q: "budget=500&usage=intensif&usages=jeux&prio=jeux,fluidite,autonomie&taille=grand&5g=1", note: "P13 + 5G, 500 €", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A27 5G 329 · REDMI 15 5G 229" },
  { id: "P15", q: "budget=600&usage=intensif&usages=video&prio=video,photo,ecran", note: "intensif, filmer, vidéo › photo › écran", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A57 5G 509 · Galaxy A37 5G 539" },
  { id: "P16", q: "budget=800&usage=intensif&usages=travail&prio=autonomie,fluidite,longevite&taille=standard&doublesim=1", note: "travail, autonomie › fluidité › longévité, standard, double SIM", audit: "REDMI Note 17 Pro 5G 359 · Galaxy S26 FE 799 · Galaxy A57 5G 509" },
  { id: "P17", q: "budget=500&etat=reconditionne&usages=photo,video&prio=photo,video&taille=compact&os=ios", note: "recond., photo › vidéo, compact, iPhone", audit: "iPhone 14 379,98 · iPhone 13 279,98 · —" },
  { id: "P18", q: "budget=1200&usage=intensif&usages=video&prio=video,photo,ecran&os=ios", note: "P15 en iPhone, 1 200 €", audit: "iPhone 17 1 119 · iPhone 16 1 019 · iPhone 17e 869" },
  { id: "P19", q: "budget=1600&usage=intensif&usages=jeux&prio=jeux,fluidite,ecran&taille=grand", note: "jeu › fluidité › écran, grand, 1 600 €", audit: "Galaxy S26 Ultra 1 569 · Galaxy S26+ 1 369 · Galaxy Z Flip8 1 299" },
  { id: "P20", q: "budget=2000&usage=intensif&usages=photo,video&prio=photo,video,autonomie&os=any&etanche=1&sansfil=1", note: "photo › vidéo › autonomie, ouvert, étanche + sans fil", audit: "iPhone 18 Pro 1 479 · iPhone 18 Pro Max 1 629 · Galaxy S26 Ultra 1 569" },
  { id: "P21", q: "budget=2500&usage=intensif&usages=media,travail&prio=ecran,fluidite,autonomie&taille=pliable&os=any", note: "écran › fluidité › autonomie, pliable, ouvert", audit: "Galaxy Z Fold8 Ultra 2 199 · iPhone Duo 2 339 · Galaxy Z Fold8 1 999" },
  { id: "P23", q: "budget=400&prio=autonomie,photo", note: "autonomie › photo", audit: "REDMI Note 17 Pro 5G 359 · Moto G77 274 · REDMI Note 17 248" },
  { id: "P24", q: "budget=400&prio=photo,autonomie", note: "photo › autonomie", audit: "REDMI Note 17 Pro 5G 359 · Galaxy A27 5G 329 · Galaxy A17 199" },
  { id: "P25", q: "budget=400&etat=occasion", note: "occasion entre particuliers", audit: "Pixel 7 Pro ? · Pixel Fold ? · Nothing Phone (4a) ?" },
  { id: "P26", q: "budget=1000&usages=media&prio=ecran,longevite&taille=standard&os=any", note: "médias, écran › longévité, standard, ouvert", audit: "Galaxy S26 FE 799 · Galaxy A27 5G 329 · iPhone 17e 869" },
  { id: "P27", q: "budget=350&usage=leger&usages=appels&prio=prix,resistance", note: "léger, appels, prix › résistance", audit: "REDMI A7 Pro 146,89 · Moto g06 159 · REDMI 15C 169,99" },
  { id: "P28", q: "budget=1200&usage=intensif&usages=travail&prio=longevite,fluidite,autonomie&taille=compact&sansfil=1&etanche=1", note: "longévité › fluidité › autonomie, compact, étanche + sans fil", audit: "Galaxy S26 1 119 · Galaxy S26 FE 799 · —" },
];

/** Applique les valeurs par défaut de l'audit puis lit les paramètres comme le site. */
export function auditAnswers(q: string): Answers {
  const p = new URLSearchParams(q);
  const d: Record<string, string> = { etat: "neuf", usage: "moyen", usages: "photo", prio: "photo", os: "android" };
  for (const [k, v] of Object.entries(d)) if (!p.has(k)) p.set(k, v);
  const a = parseAnswers(Object.fromEntries(p.entries()));
  if (!a) throw new Error(`profil illisible : ${q}`);
  return a;
}

const days = (iso: string) => Math.floor((today.getTime() - new Date(iso).getTime()) / 864e5);
const eur = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));

export function replay(id: string, q: string) {
  const a = auditAnswers(q);
  const choices = topChoices(a, models, today);
  const ex = choices.length ? explainChoices(choices, a, today) : { items: [] as { lead: string }[] };
  const alerts: string[] = [];
  for (const c of choices) {
    const t = offerTotal(c.offer);
    if (t !== null && t > a.budget) alerts.push(`${c.model.name} dépasse le budget`);
    if (a.os !== "any" && c.model.os !== a.os) alerts.push(`${c.model.name} hors système`);
    if (days(c.offer.checked_at) > 3) alerts.push(`${c.model.name} : offre de ${days(c.offer.checked_at)} j`);
    if (!a.conditions.includes(c.offer.condition as never)) alerts.push(`${c.model.name} : état ${c.offer.condition} non coché`);
  }
  if (new Set(choices.map((c) => c.model.id)).size !== choices.length) alerts.push("doublon de modèle");
  return {
    a, mode: rangeMode(a),
    rows: choices.map((c, i) => ({
      rank: i + 1, name: c.model.name, storage: c.config.storage_gb, condition: c.offer.condition, total: c.total ?? c.shown,
      age: days(c.offer.checked_at), seller: c.offer.seller, gamme: rangeEvidence(c.model, today).level,
      lead: (ex.items[i] as { lead?: string } | undefined)?.lead ?? "",
    })),
    alerts,
  };
}

function render(): string {
  const out: string[] = [
    `# Étape 3 · Rejeu des 27 profils de l'audit (catalogue figé, ${today.toISOString().slice(0, 16)}Z)`,
    "",
    `Catalogue : \`${path.basename(catalogPath)}\`. Profil P22 = rejeu de P01 (témoin, exclu des totaux) : vérifié identique ci-dessous.`,
    "L'audit a été fait en ligne (offres du jour de la visite) ; le catalogue figé contient les offres conservées localement. Un écart peut donc venir des prix (offres expirées ou absentes du figé) et pas seulement du moteur : la colonne « Raison » le précise.",
    "",
    "| Profil | Réponses | Mode gamme | Audit (en ligne) | Après étape 2 (figé) : rang · modèle · capacité · état · total · ancienneté de l'offre | Alertes |",
    "|---|---|---|---|---|---|",
  ];
  const p01 = JSON.stringify(replay("P01", AUDIT[0].q).rows);
  const p22 = JSON.stringify(replay("P22", AUDIT[0].q).rows);
  for (const p of AUDIT) {
    const r = replay(p.id, p.q);
    const pod = r.rows.length ? r.rows.map((x) => `${x.rank}. ${x.name} · ${x.storage} Go · ${x.condition} · ${eur(x.total)} € · ${x.age} j`).join("<br>") : "aucune offre admissible (pistes sans rang)";
    out.push(`| ${p.id} | ${p.note} | ${r.mode} | ${p.audit} | ${pod} | ${r.alerts.join(" ; ") || "aucune"} |`);
  }
  out.push("", `Témoin P22 = P01 : **${p01 === p22 ? "identique" : "DIFFÉRENT"}**.`, "");
  for (const id of ["P14", "P15", "P28"]) {
    const p = AUDIT.find((x) => x.id === id)!;
    out.push("", "---", "", renderTrace(`${id} — ${p.note} (${p.q})`, trace(auditAnswers(p.q), models, today), today));
  }
  return out.join("\n");
}

if (process.argv[1]?.endsWith("audit27.ts")) {
  const md = render();
  const file = arg("sortie");
  if (file) { fs.writeFileSync(file, md); console.log(`Écrit : ${path.resolve(file)}`); } else console.log(md);
}
