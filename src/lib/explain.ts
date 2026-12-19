// Explications comparatives des 3 choix : pourquoi le N°1 passe devant, et pourquoi préférer chaque alternative.
//
// Règles :
//  - on s'appuie sur les critères réellement utilisés par le classement (engine.rank) et sur des données publiées ;
//  - un avantage partagé par tous les choix est dit une seule fois (`shared`), puis on explique ce qui les départage ;
//  - jamais de qualité photo déduite des mégapixels, jamais d'autonomie déduite des seuls mAh ;
//  - quand les données ne permettent pas de trancher, on le dit en une phrase.

import { formatMatches, photoKnown, videoClass, type Answers, type Choice, type PhotoKey, type Priority } from "./engine";
import { keepYearsVerdict, securityDeadline, untilPhrase, type Deadline } from "./support";
import { aspectPhrase, type Aspect } from "./reviews";
import { summary, type DuelPhone } from "./duelSummary";
import { evidence } from "./duelEvidence";
import { era } from "./duelContext";
import { elide } from "./elide";

export interface ChoiceExplanation {
  /** Phrase affichée juste après le modèle et le prix : répond à la priorité du visiteur. */
  lead: string;
  /** Ce qui le départage du N°1 (pour le N°1 : du N°2), avec ce que coûte ou rapporte l'écart de prix. */
  versus: string | null;
  /** Pour une alternative : pourquoi le N°1 passe devant. */
  behind: string | null;
  /** Limite des données, en une phrase. */
  limit: string | null;
  /** Compromis principal, s'il est documenté. */
  tradeoff: string | null;
  /** Avis des tests publiés (presse spécialisée), ou ce qui manque pour la priorité du visiteur. */
  press: string | null;
  /** Autres différences relevées par le comparateur, qui n'ont PAS compté dans le classement. */
  others?: string | null;
}

export interface ChoicesExplanation {
  /** Avantage commun à tous les choix, dit une seule fois au-dessus des cartes. */
  shared: string | null;
  items: ChoiceExplanation[];
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const dec = (v: number) => String(v).replace(".", ",");
const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} €`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « le POCO X8 Pro », « l'iPhone 16e » */
export const le = (name: string) => (/^[aeiouyéèh]/i.test(name) ? `l'${name}` : `le ${name}`);

function joinFr(parts: string[]) {
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`;
}

/** Fabricant qui publie l'engagement (REDMI et POCO sont des marques de Xiaomi). */
const maker = (c: Choice) => (c.model.brand_id === "redmi" || c.model.brand_id === "poco" ? "Xiaomi" : c.model.brand_name);

const amount = (c: Choice) => c.total ?? c.shown;

// ───────── Photo : équipement annoncé (mêmes éléments que le score photo) ─────────

interface Feature { key: string; label: string }

export function photoFeatures(specs: Record<string, unknown>): Feature[] {
  const f: Feature[] = [];
  const z = num(specs.optical_zoom);
  if (z && z > 1) f.push({ key: `tele${z}`, label: `un téléobjectif ${dec(z)}x` });
  else if (z === null && typeof specs.cameras === "string" && /t[ée]l[ée]objectif/i.test(specs.cameras))
    f.push({ key: "tele", label: "un téléobjectif (grossissement non publié)" });
  if (specs.ois === true) f.push({ key: "ois", label: "une stabilisation optique" });
  if (typeof specs.cameras === "string" && /ultra[ ‑-]*grand[ ‑-]*angle/i.test(specs.cameras)) f.push({ key: "uw", label: "un ultra grand-angle" });
  return f;
}
const de = (label: string) => label.replace(/^une /, "d'une ").replace(/^un /, "d'un ").replace(/^la /, "de la ");
const hasKey = (list: Feature[], k: string) => list.some((f) => f.key === k);
const minus = (a: Feature[], b: Feature[]) => a.filter((f) => !hasKey(b, f.key));
const featKey = (f: Feature): PhotoKey => (f.key.startsWith("tele") ? "zoom" : (f.key as PhotoKey));

/**
 * Équipements photo comparables entre a et b : seulement les critères publiés pour les deux (comme le classement).
 * `unknown` : ce que a annonce mais qu'on ne peut pas comparer, faute de donnée publiée pour b.
 */
/** Sous-critères photo publiés chez ref mais pas chez c (ni « oui » ni « non ») : à ne pas taire. */
function photoUnknownVs(c: Choice, ref: Choice): string[] {
  const kc = photoKnown(c.model.specs), kr = photoKnown(ref.model.specs);
  const names: Record<PhotoKey, string> = { zoom: "son zoom", ois: "sa stabilisation optique", uw: "son ultra grand-angle", chip: "sa puce" };
  return (Object.keys(names) as PhotoKey[]).filter((k) => kr.has(k) && !kc.has(k)).map((k) => names[k]);
}

function comparablePhoto(a: Choice, b: Choice) {
  const ka = photoKnown(a.model.specs), kb = photoKnown(b.model.specs);
  const ok = (f: Feature) => ka.has(featKey(f)) && kb.has(featKey(f));
  const fa = photoFeatures(a.model.specs), fb = photoFeatures(b.model.specs);
  return { fa: fa.filter(ok), fb: fb.filter(ok), unknown: minus(fa, fb).filter((f) => !ok(f)) };
}




/** Équipements photo que la fiche publie comme absents (« non »), jamais ceux qui sont simplement inconnus. */
export function photoAbsent(specs: Record<string, unknown>): string[] {
  const out: string[] = [];
  const cams = typeof specs.cameras === "string" && specs.cameras.trim() !== "" ? specs.cameras : null;
  const z = num(specs.optical_zoom);
  if ((z !== null && z <= 1) || (z === null && cams && !/t[ée]l[ée]objectif/i.test(cams))) out.push("téléobjectif");
  if (specs.ois === false) out.push("stabilisation optique");
  if (cams && !/ultra[ ‑-]*grand[ ‑-]*angle/i.test(cams)) out.push("ultra grand-angle");
  return out;
}

/** « vidéo 4K à 60 i/s », « vidéo 4K à 30 i/s », « vidéo 1080p » (définition et cadence annoncées) ; null si non publié. */
export function videoClassLabel(specs: Record<string, unknown>): string | null {
  const c = videoClass(specs);
  return c === "4k60" ? "vidéo 4K à 60 i/s" : c === "4k30" ? "vidéo 4K à 30 i/s" : c === "1080p60" ? "vidéo 1080p à 60 i/s" : c === "1080p" ? "vidéo 1080p" : null;
}

// ───────── Suivi de sécurité ─────────

const sec = (c: Choice, today: Date) => securityDeadline(c.model.support, today);

/** Formulation du suivi restant : échéance connue, durée seule annoncée, ou rien de publié. */
export function securityPhrase(d: Deadline, brand: string): string {
  if (d.state === "en_cours" || d.state === "dernier_jour")
    return `correctifs de sécurité annoncés ${untilPhrase(d)} (encore ${d.remainingLabel})`;
  if (d.state === "inconnue" && d.announcedYears)
    return `${dec(d.announcedYears)} ans de correctifs de sécurité annoncés par ${brand}, sans date de départ publiée : temps restant à vérifier`;
  if (d.state === "inconnue") return "aucune durée de correctifs de sécurité publiée";
  return "période de correctifs de sécurité terminée";
}

// ───────── Critère principal : la phrase qui répond à la priorité ─────────

function priorityFact(p0: Priority, c: Choice, today: Date): string | null {
  const s = c.model.specs;
  switch (p0) {
    case "photo": {
      const f = photoFeatures(s);
      if (f.length) return `Pour la photo, il réunit ${joinFr(f.map((x) => x.label))}.`;
      // « Non » publié ≠ inconnu : on dit ce que la fiche annonce comme absent, et seulement cela.
      const absent = photoAbsent(s);
      return absent.length ? `Pour la photo, sa fiche n'annonce ${absent.map((x) => `ni ${x}`).join(", ")}.` : null;
    }
    case "longevite":
      return `${cap(securityPhrase(sec(c, today), maker(c)))}.`;
    case "autonomie": {
      const m = num(c.model.measured.autonomy_h);
      if (m !== null) return `${num(s.battery_mah) ? `Batterie de ${num(s.battery_mah)!.toLocaleString("fr-FR")} mAh, j` : "J"}usqu'à ${Math.round(m)} h annoncées sur l'étiquette européenne.`;
      const mah = num(s.battery_mah), inch = num(s.screen_in);
      return mah !== null && inch !== null ? `Batterie annoncée de ${mah.toLocaleString("fr-FR")} mAh pour un écran de ${dec(inch)}″.` : null;
    }
    case "jeux": {
      const hz = num(s.refresh_hz);
      return typeof s.chip === "string"
        ? `Puce ${s.chip}${hz && hz >= 120 ? ` et écran ${hz} Hz` : ""}.`
        : null;
    }
    case "une_main": {
      const w = num(s.width_mm), g = num(s.weight_g);
      return w !== null && g !== null ? `Pour l'utiliser à une main : ${dec(w)} mm de large et ${dec(g)} g.` : null;
    }
    case "fluidite": {
      const hz = num(s.refresh_hz);
      return typeof s.chip === "string"
        ? `Pour la fluidité, puce ${s.chip}${hz && hz >= 90 ? ` et écran ${hz} Hz` : ""}.`
        : null;
    }
    case "video": {
      const res = videoClassLabel(s);
      const ois = s.ois === true ? "avec stabilisation optique" : s.ois === false ? "sans stabilisation optique" : null;
      if (!res && !ois) return null;
      return `${cap(res ?? "vidéo")}${ois ? `, ${ois}` : ""}.`;
    }
    case "ecran": {
      const tech = typeof s.screen_tech === "string" ? s.screen_tech : null, hz = num(s.refresh_hz);
      const f = [tech ? `dalle ${tech}` : null, hz ? `${hz} Hz` : null].filter((x): x is string => !!x);
      return f.length ? `Écran : ${f.join(", ")}.` : null;
    }
    case "resistance": {
      const ip = typeof s.ip === "string" ? s.ip : null;
      if (!ip) return null;
      const drop = typeof s.eu_drop_class === "string" ? `, classe ${s.eu_drop_class} de résistance aux chutes (étiquette UE)` : "";
      return `Résistance : indice ${ip} annoncé${drop}.`;
    }
    case "prix":
      return isDatedChoice(c)
        ? "Prix relevé à une date passée : une piste à vérifier, pas le moins cher garanti aujourd'hui."
        : c.total === null
          ? "Prix affiché sans la livraison : total non confirmé, il n'est pas désigné comme le moins cher."
          : "C'est le prix le plus bas parmi les offres qui respectent tes critères.";
    default:
      return null;
  }
}

const NO_DATA: Record<Priority, string> = {
  photo: "Ses équipements photo (zoom, stabilisation, ultra grand-angle) ne sont pas publiés : ce critère n'a pas pu être comparé.",
  longevite: "Aucune durée de correctifs de sécurité n'est publiée pour ce modèle.",
  autonomie: "Sa batterie n'est pas renseignée : son autonomie n'a pas pu être comparée.",
  jeux: "Sa puce n'est pas renseignée : ses performances n'ont pas pu être comparées.",
  une_main: "Ses dimensions ne sont pas renseignées : la prise en main n'a pas pu être comparée.",
  video: "Ses caractéristiques vidéo ne sont pas publiées : ce critère n'a pas pu être comparé.",
  fluidite: "Sa puce n'est pas renseignée : sa fluidité n'a pas pu être comparée.",
  ecran: "Les caractéristiques de son écran ne sont pas publiées : ce critère n'a pas pu être comparé.",
  resistance: "Son indice d'étanchéité n'est pas publié : sa résistance n'a pas pu être comparée.",
  prix: "",
};

/** Le N°1 et le N°2 sont-ils à égalité sur la priorité principale, selon nos données ? */
function tiedOnPriority(p0: Priority, a: Choice, b: Choice, today: Date): boolean {
  switch (p0) {
    case "photo": {
      const { fa, fb } = comparablePhoto(a, b);
      return !minus(fa, fb).length && !minus(fb, fa).length;
    }
    case "longevite": {
      const da = sec(a, today), db = sec(b, today);
      return da.monthsLeft === db.monthsLeft && (da.announcedYears ?? null) === (db.announcedYears ?? null);
    }
    default: {
      const na = a.norms?.[p0], nb = b.norms?.[p0];
      return na === null || nb === null || na === undefined || nb === undefined ? false : Math.abs(na - nb) < 0.02;
    }
  }
}

/** Deux choix indiscernables pour le classement : même prix, même critère principal, même score. */
function equivalent(p0: Priority, a: Choice, b: Choice, today: Date): boolean {
  const score = (c: Choice) => (c.parts ? c.parts.priorities + c.parts.usages + c.parts.profile : NaN);
  return Math.abs(amount(a) - amount(b)) < 1 && tiedOnPriority(p0, a, b, today) && Math.abs(score(a) - score(b)) < 0.005;
}

/** Compromis principal documenté (jamais une donnée inconnue présentée comme un défaut technique). */
function tradeoff(p0: Priority, c: Choice, answers: Answers, today: Date): string | null {
  const s = c.model.specs;
  const second = answers.priorities[1];
  if (second && c.norms && c.norms[second] === null) return `le critère « ${PRIORITY_LABELS_SHORT[second]} » n'a pas pu être évalué faute de donnée publiée.`;
  if (second && c.norms && (c.norms[second] ?? 1) < 0.5) return `moins bien placé que d'autres pour ${PRIORITY_LABELS_SHORT[second]}.`;
  const d = sec(c, today);
  if (p0 !== "longevite" && d.state === "inconnue" && !d.announcedYears) return "durée restante des correctifs de sécurité à confirmer.";
  if (p0 !== "longevite" && (d.state === "periode_terminee" || d.state === "support_termine")) return "sa période de correctifs de sécurité est terminée.";
  const g = num(s.weight_g);
  if (p0 !== "une_main" && g !== null && g >= 215) return `plutôt lourd (${dec(g)} g).`;
  const w = num(s.width_mm);
  if (p0 !== "une_main" && w !== null && w >= 77.5) return `large en main (${dec(w)} mm).`;
  const ram = c.config.ram_gb ?? num(s.ram_gb);
  if ((p0 === "jeux" || answers.usage === "intensif") && ram !== null && ram < 8) return `${dec(ram)} Go de mémoire vive seulement.`;
  return null;
}

const PRIORITY_LABELS_SHORT: Record<Priority, string> = {
  photo: "la photo", autonomie: "l'autonomie", jeux: "les jeux", une_main: "l'usage à une main", longevite: "la durée de suivi", prix: "le prix",
  video: "la vidéo", fluidite: "la fluidité", ecran: "l'écran", resistance: "la résistance",
};

// ───────── Comparaison concrète (même moteur que le comparateur) ─────────

function asDuel(c: Choice, today: Date): DuelPhone {
  const m = c.model;
  return {
    id: m.id, name: m.name, release: m.release_date ?? null,
    specs: { ...m.specs, autonomy_h: m.measured.autonomy_h, charge_measured: m.measured.charge_measured ?? m.specs.charge_measured },
    months: sec(c, today).monthsLeft, reviews: m.reviews ?? {}, price: amount(c),
    storage: c.config.storage_gb || null, condition: c.offer.condition, evidence: evidence(m.id, m.specs.battery_mah),
  };
}
/** Ce que le comparateur ne voit pas : niveau de puce sans mesure, années de mises à jour annoncées, stockage. */
function extras(x: Choice, y: Choice, today: Date, known: string[]): string[] {
  const out: string[] = [];
  const tx = num(x.model.specs.chip_tier), ty = num(y.model.specs.chip_tier);
  const px = num(x.model.specs.chip_score), py = num(y.model.specs.chip_score);
  const chip = typeof x.model.specs.chip === "string" ? x.model.specs.chip : null;
  if (!known.some((t) => /puce|puissance/.test(t))) {
    if (px !== null && py !== null && py > 0 && px / py >= 1.1)
      out.push(`une puce${chip ? ` ${chip}` : ""} environ ${Math.round((px / py - 1) * 100)} % plus puissante`);
    else if ((px === null || py === null) && tx !== null && ty !== null && tx > ty) out.push(`une puce plus puissante${chip ? ` (${chip})` : ""}`);
  }
  const rank = { tres_bon: 2, correct: 1, faible: 0 } as Record<string, number>;
  const ax = x.model.reviews?.autonomie?.verdict, ay = y.model.reviews?.autonomie?.verdict;
  if (ax && ay && rank[ax] !== undefined && rank[ay] !== undefined && rank[ax] > rank[ay] && !known.some((t) => /autonomie|tient/.test(t)))
    out.push("une meilleure autonomie selon les tests");
  const dx = sec(x, today), dy = sec(y, today);
  if (!known.some((t) => /mises à jour/.test(t))) {
    if (dx.announcedYears && dy.monthsLeft === null && !dy.announcedYears) out.push(`${dec(dx.announcedYears)} ans de mises à jour de sécurité annoncés par ${maker(x)}`);
    else if (dx.announcedYears && dy.announcedYears && dx.announcedYears - dy.announcedYears >= 1) out.push(`${dec(dx.announcedYears - dy.announcedYears)} an${dx.announcedYears - dy.announcedYears >= 2 ? "s" : ""} de mises à jour en plus`);
  }
  if (x.config.storage_gb > 0 && y.config.storage_gb > 0 && x.config.storage_gb > y.config.storage_gb)
    out.push(`${x.config.storage_gb >= 1024 ? x.config.storage_gb / 1024 + " To" : x.config.storage_gb + " Go"} de stockage au lieu de ${y.config.storage_gb >= 1024 ? y.config.storage_gb / 1024 + " To" : y.config.storage_gb + " Go"}`);
  return out;
}
/** Ce que x apporte face à y, et l'inverse : phrases prêtes à lire, sans le prix (traité à part). */
function gainsBetween(x: Choice, y: Choice, today: Date) {
  const g = summary(asDuel(x, today), asDuel(y, today), "general", false).gains;
  // Dans une liste, on garde l'essentiel : « une recharge très rapide (100 W contre 27 W) », sans la précision après « : ».
  const clean = (list: string[]) => list.filter((t) => t !== "un prix plus bas").map((t) => elide(t.replace(/\s*:\s.*$/, "")));
  const gx = clean(g.a), gy = clean(g.b);
  return { x: [...gx, ...extras(x, y, today, gx)], y: [...gy, ...extras(y, x, today, gy)] };
}
/** Ce qui touche la priorité du visiteur passe en premier. */
const FIRST: Partial<Record<Priority, RegExp>> = {
  jeux: /puce|jeu/, fluidite: /puce|fluid/, autonomie: /autonomie|tient|batterie|recharge/, photo: /photo|nuit|zoom|téléobjectif/,
  video: /vidéo|film/, ecran: /écran|soleil/, longevite: /mises à jour/, une_main: /main|léger|compact/,
};
function byPriority(list: string[], p0: Priority) {
  const re = FIRST[p0];
  return re ? [...list.filter((t) => re.test(t)), ...list.filter((t) => !re.test(t))] : list;
}
/** Pour le bloc « ajouter 50 ou 100 € » : ce que l'offre plus chère apporte, et ce qu'elle fait perdre. */
export function upgradeGains(next: Choice, base: Choice, today: Date, p0?: Priority): { gains: string[]; losses: string[] } {
  const g = gainsBetween(next, base, today);
  const x = p0 ? byPriority(g.x, p0) : g.x, y = p0 ? byPriority(g.y, p0) : g.y;
  return { gains: x.slice(0, 3), losses: y.slice(0, 2) };
}
const au = (name: string) => le(name).replace(/^le /, "au ").replace(/^l'/, "à l'");
const money = (d: number) => eur(d);
const incl = (a: Choice, b: Choice) => (a.total !== null && b.total !== null ? ", livraison comprise" : "");
/** Prix daté (à confirmer) : jamais comparé au présent à un autre prix (ni « de moins », ni « le moins cher »). */
export const isDatedChoice = (c: Pick<Choice, "kind">) => c.kind === "date";
/** Total non confirmé (étape 3 bis) : prix daté OU offre récente dont la livraison est inconnue. Jamais d'écart chiffré. */
export const isUnconfirmedTotal = (c: Pick<Choice, "kind" | "total">) => c.kind === "date" || c.total === null;
const datedPair = (a: Choice, b: Choice) => isUnconfirmedTotal(a) || isUnconfirmedTotal(b);

// ───────── Facteurs décisifs (repris du calcul : contributions de rank()) ─────────

export type FactorKey = Priority | "taille" | "duree" | "lisible";
/** Écart de points en dessous duquel une contribution ne départage pas (arrondis, données identiques). */
const FACTOR_EPS = 0.005;

export interface Decisive {
  /** Facteurs où x gagne des points sur y (du plus fort au plus faible), et ceux où il en perd. */
  wins: { k: FactorKey; delta: number }[];
  losses: { k: FactorKey; delta: number }[];
  /** Égalité de score : seul un départage technique (prix, capacité) les sépare. */
  tie: boolean;
  /** Prix de x moins prix de y. */
  priceDiff: number;
}

export function decisiveFactors(x: Choice, y: Choice): Decisive {
  const keys = new Set([...Object.keys(x.contrib ?? {}), ...Object.keys(y.contrib ?? {})]) as Set<FactorKey>;
  const d = [...keys].map((k) => ({ k, delta: (x.contrib?.[k] ?? 0) - (y.contrib?.[k] ?? 0) }));
  const wins = d.filter((v) => v.delta > FACTOR_EPS).sort((p, q) => q.delta - p.delta);
  const losses = d.filter((v) => v.delta < -FACTOR_EPS).sort((p, q) => p.delta - q.delta);
  const sx = x.score ?? NaN, sy = y.score ?? NaN;
  return { wins, losses, tie: Math.abs(sx - sy) < FACTOR_EPS, priceDiff: Math.round((amount(x) - amount(y)) * 100) / 100 };
}

const fr1 = (v: number) => dec(Math.round(v * 10) / 10);
const hours = (c: Choice) => num(c.model.measured.autonomy_h);
const mah = (c: Choice) => num(c.model.specs.battery_mah);

/** Fait concret derrière un facteur, x comparé à y (jamais la gamme). null : rien de précis à citer. */
export function factorFact(k: FactorKey, x: Choice, y: Choice, answers: Answers, today: Date): string | null {
  const sx = x.model.specs, sy = y.model.specs;
  switch (k) {
    case "autonomie": {
      const hx = hours(x), hy = hours(y);
      if (hx !== null && hy !== null) return `une autonomie mesurée de ${fr1(hx)} h contre ${fr1(hy)} h (étiquette énergie UE)`;
      const mx = mah(x), my = mah(y);
      if (hx !== null) return `une autonomie mesurée de ${fr1(hx)} h (celle du ${y.model.name} est estimée d'après sa batterie)`;
      if (mx !== null && my !== null) return `une plus grosse batterie (${mx.toLocaleString("fr-FR")} mAh contre ${my.toLocaleString("fr-FR")}, simple indice : autonomie non mesurée)`;
      return "une meilleure autonomie selon les tests";
    }
    case "fluidite": case "jeux": {
      const key = k === "jeux" ? "chip_gaming" : "chip_score";
      const px = num(sx[key]) ?? num(sx.chip_score), py = num(sy[key]) ?? num(sy.chip_score);
      if (px !== null && py !== null && py > 0 && px > py) return `une puce environ ${Math.round((px / py - 1) * 100)} % plus puissante${k === "jeux" ? " en graphisme" : ""}`;
      if (px !== null && py === null) return "une puissance mesurée (celle de l'autre n'est pas publiée)";
      const hx = num(sx.refresh_hz), hy = num(sy.refresh_hz);
      if (hx !== null && hy !== null && hx > hy) return `un écran plus fluide (${hx} Hz contre ${hy})`;
      const rx = x.config.ram_gb ?? num(sx.ram_gb), ry = y.config.ram_gb ?? num(sy.ram_gb);
      if (rx !== null && ry !== null && rx > ry) return `plus de mémoire vive (${rx} Go contre ${ry})`;
      return null;
    }
    case "longevite": {
      const mx = sec(x, today).monthsLeft, my = sec(y, today).monthsLeft;
      if (mx !== null && my !== null && mx > my) return `${mx - my} mois de correctifs de sécurité en plus (${mx} contre ${my})`;
      return mx !== null && my === null ? `une fin de suivi publiée (${mx} mois restants), inconnue pour le ${y.model.name}` : null;
    }
    case "photo": {
      const { fa, fb } = comparablePhoto(x, y);
      const extra = minus(fa, fb);
      if (extra.length) return extra.map((f) => f.label).join(", ");
      const rx = x.model.reviews?.photo?.verdict, ry = y.model.reviews?.photo?.verdict;
      if (rx && rx !== ry) return "de meilleurs résultats dans les tests photo";
      if (num(sx.chip_tier) !== null && num(sy.chip_tier) !== null && num(sx.chip_tier)! > num(sy.chip_tier)!)
        return "une puce plus puissante pour traiter les photos, à équipement photo identique";
      return null;
    }
    case "video": {
      const cx = videoClass(sx), cy = videoClass(sy);
      const order = ["1080p", "1080p60", "4k30", "4k60"];
      if (cx && cy && order.indexOf(cx) > order.indexOf(cy)) return `la ${videoClassLabel(sx)!.replace(/^vidéo /, "vidéo ")} (contre ${videoClassLabel(sy)!.replace(/^vidéo /, "")})`;
      if (sx.ois === true && sy.ois !== true) return "une stabilisation optique";
      const rx = x.model.reviews?.video?.verdict, ry = y.model.reviews?.video?.verdict;
      if (rx && rx !== ry) return "de meilleurs résultats dans les tests vidéo";
      if (num(sx.chip_tier) !== null && num(sy.chip_tier) !== null && num(sx.chip_tier)! > num(sy.chip_tier)!)
        return "une puce plus puissante pour traiter la vidéo, à équipement vidéo identique";
      return null;
    }
    case "ecran": {
      const t = typeof sx.screen_tech === "string" ? sx.screen_tech : null, h = num(sx.refresh_hz);
      return t || h ? `un meilleur écran (${[t, h ? `${h} Hz` : null].filter(Boolean).join(", ")})` : null;
    }
    case "resistance": return typeof sx.ip === "string" ? `une meilleure protection (${sx.ip}${typeof sy.ip === "string" ? ` contre ${sy.ip}` : ""})` : null;
    case "une_main": {
      const w = num(sx.width_mm), g = num(sx.weight_g);
      return w !== null && g !== null ? `un gabarit plus maniable (${fr1(w)} mm, ${fr1(g)} g)` : null;
    }
    case "prix": return "un prix plus bas";
    case "taille": {
      if (!answers.size) return null;
      const inch = num(sx.screen_in), other = num(sy.screen_in);
      const label = answers.size === "grand" ? "grand écran" : answers.size;
      // Dans le format : on le dit. Hors format mais plus proche de la borne : on dit seulement « plus proche ».
      if (formatMatches(x.model, answers.size)) return `le format ${label} que tu as demandé${inch !== null ? ` (${dec(inch)}″)` : ""}`;
      return inch !== null && other !== null ? `un écran plus proche du format ${label} (${dec(inch)}″ contre ${dec(other)}″)` : null;
    }
    case "duree": return answers.keepYears ? `un suivi de sécurité qui couvre mieux tes ${answers.keepYears} ans` : null;
    case "lisible": return "un écran plus grand, plus lisible";
  }
}

const FACTOR_LABEL: Record<FactorKey, string> = {
  photo: "la photo", video: "la vidéo", autonomie: "l'autonomie", fluidite: "la fluidité", jeux: "les jeux", ecran: "l'écran",
  resistance: "la résistance", une_main: "la prise en main", longevite: "la durée de suivi", prix: "le prix",
  taille: "le format", duree: "la durée de conservation", lisible: "la lisibilité",
};

/** Facteurs cités avec leur fait concret ; à défaut de fait précis, le nom du critère (jamais une gamme). */
function factorList(list: { k: FactorKey }[], x: Choice, y: Choice, answers: Answers, today: Date, max: number): string[] {
  return list.slice(0, max).map((f) => factorFact(f.k, x, y, answers, today) ?? `un avantage sur ${FACTOR_LABEL[f.k]}`);
}

/** Incertitude : un facteur décisif repose sur une estimation ou une donnée inconnue. */
function uncertainty(keys: FactorKey[], x: Choice, y: Choice): string | null {
  const weak = keys.filter((k) => k in (x.coverage ?? {}) && [x, y].some((c) => {
    const cv = c.coverage?.[k as Priority];
    return cv === "estimation" || cv === "inconnu" || cv === "partielle";
  }));
  return weak.length ? `Données incomplètes sur ${joinFr(weak.map((k) => FACTOR_LABEL[k]))} : l'écart repose en partie sur une estimation.` : null;
}

/** « grâce à » + groupe nominal : « le format » → « au format », « les » → « aux ». */
const grace = (items: string[]) => joinFr(items.map((t) => (/^le /.test(t) ? t.replace(/^le /, "au ") : /^les /.test(t) ? t.replace(/^les /, "aux ") : `à ${t}`)));
/** Fait cité entre parenthèses : sans parenthèses imbriquées. */
const flat = (t: string) => t.replace(/\s*\(([^)]*)\)/g, ", $1");

const priceLine = (diff: number, a: Choice, b: Choice) =>
  datedPair(a, b) ? "" : diff <= -1 ? ` Il coûte ${money(-diff)} de moins${incl(a, b)}.` : diff >= 1 ? ` Il coûte ${money(diff)} de plus${incl(a, b)}.` : "";

/** N°1 face au N°2 : ce qui le fait réellement passer devant (contributions), la concession, le prix, l'incertitude. */
function leaderWhy(p0: Priority, a: Choice, b: Choice, answers: Answers, today: Date): string {
  const f = decisiveFactors(a, b);
  if (!f.wins.length) {
    const by = datedPair(a, b) ? (isUnconfirmedTotal(b) && !isUnconfirmedTotal(a) ? " : son total est confirmé, celui de l'autre reste à vérifier" : " ; totaux à vérifier avant de les départager") : f.priceDiff <= -1 ? ` : il passe devant parce qu'il coûte ${money(-f.priceDiff)} de moins` : " : même prix, départagés par la capacité de stockage";
    return `À égalité avec ${le(b.model.name)} sur tes critères, d'après les données disponibles${by}.`;
  }
  if (f.tie) {
    // Écart de score minime : le dire, et nommer ce qui le place de justesse devant.
    return `Quasi à égalité avec ${le(b.model.name)} sur tes critères : ${joinFr(factorList(f.wins, a, b, answers, today, 1))} le place de justesse devant.${priceLine(f.priceDiff, a, b)}`;
  }
  const lostP0 = f.losses.find((l) => l.k === p0);
  const wins = factorList(f.wins, a, b, answers, today, 2);
  const lossFact = lostP0 ? factorFact(p0, b, a, answers, today) : null;
  const head = lostP0
    ? `Moins bon que ${le(b.model.name)} sur ${FACTOR_LABEL[p0]}${lossFact ? ` (${le(b.model.name)} a ${flat(lossFact)})` : ""}, il passe devant grâce ${grace(wins)}, qui pèse${wins.length > 1 ? "nt" : ""} davantage dans tes réponses.`
    : `${Math.abs((a.score ?? 0) - (b.score ?? 0)) < 0.03 ? "De peu devant" : "Devant"} ${le(b.model.name)} grâce ${grace(wins)}.`;
  const lost = f.losses.filter((l) => l !== lostP0);
  const concession = lost.length ? ` En retrait sur ${joinFr(lost.slice(0, 2).map((l) => FACTOR_LABEL[l.k]))}.` : "";
  const doubt = uncertainty(f.wins.slice(0, 2).map((w) => w.k), a, b);
  return head + concession + priceLine(f.priceDiff, a, b) + (doubt ? ` ${doubt}` : "");
}

/** Alternative : pourquoi la choisir (ses vrais avantages et le prix), et pourquoi le N°1 reste devant. */
function altWhy(p0: Priority, alt: Choice, first: Choice, answers: Answers, today: Date): { why: string; behind: string } {
  const f = decisiveFactors(alt, first);
  const own = factorList(f.wins, alt, first, answers, today, 2);
  const d = datedPair(alt, first) ? 0 : f.priceDiff;
  const why = datedPair(alt, first)
    ? own.length ? `Face ${au(first.model.name)}, il a ${joinFr(own)}.` : f.losses.length && !f.tie ? `Il ne fait pas mieux que ${le(first.model.name)} sur tes critères.` : `Il fait jeu égal avec ${le(first.model.name)} sur tes critères.`
    : d <= -1
    ? `Il coûte ${money(-d)} de moins que ${le(first.model.name)}${incl(alt, first)}${own.length ? `, et il a ${joinFr(own)}` : ""}.`
    : d >= 1
      ? own.length ? `Pour ${money(d)} de plus${incl(alt, first)}, il a ${joinFr(own)}.` : `Il coûte ${money(d)} de plus${incl(alt, first)}, sans avantage sur tes critères face ${au(first.model.name)}.`
      : own.length ? `Au même prix, il a ${joinFr(own)}.` : f.losses.length && !f.tie ? `Au même prix, il ne fait pas mieux que ${le(first.model.name)} sur tes critères.` : `Au même prix, il fait jeu égal avec ${le(first.model.name)} sur tes critères.`;
  if (!f.losses.length) return { why, behind: `À égalité sur tes critères d'après les données disponibles${d >= 1 ? ` : ${le(first.model.name)} passe devant parce qu'il coûte moins cher` : ""}.` };
  if (f.tie) return { why, behind: `Quasi à égalité sur tes critères : ${le(first.model.name)} passe de justesse devant grâce ${grace(factorList(decisiveFactors(first, alt).wins, first, alt, answers, today, 1))}.` };
  const back = decisiveFactors(first, alt);
  const behind = `${cap(le(first.model.name))} passe devant grâce ${grace(factorList(back.wins, first, alt, answers, today, 2))}.`;
  return { why, behind };
}

/** Différences du comparateur qui n'ont pas compté dans le classement (critères non demandés), sans argument de gamme. */
function otherDifferences(x: Choice, y: Choice, counted: FactorKey[], today: Date): string | null {
  const g = gainsBetween(x, y, today).x.filter((t) => !/gamme/i.test(t));
  const skip = counted.map((k) => FIRST[k as Priority]).filter((r): r is RegExp => !!r);
  // La puce compte déjà dans la photo, la vidéo, la fluidité et les jeux : ne pas la présenter comme « hors critères ».
  if (counted.some((k) => k === "photo" || k === "video" || k === "fluidite" || k === "jeux")) skip.push(/puce/);
  const rest = g.filter((t) => !skip.some((r) => r.test(t))).slice(0, 2);
  return rest.length ? `Hors de tes critères, il a aussi ${joinFr(rest)}.` : null;
}

// ───────── Point d'entrée ─────────

/** « Avis des tests (3) : photo très bonne, autonomie très bonne. » — la priorité du visiteur en premier. */
export function pressLine(p0: Priority, c: Choice): string | null {
  const r = c.model.reviews ?? {};
  const first: Aspect[] = p0 === "photo" ? ["photo", "video"] : p0 === "autonomie" ? ["autonomie"] : [];
  const order = [...first, ...(["photo", "video", "autonomie"] as Aspect[]).filter((a) => !first.includes(a))];
  const known = order.filter((a) => r[a]);
  const missing = first.find((a) => !r[a]);
  const why = p0 === "photo" ? "sa photo" : "son autonomie réelle";
  void missing; void why;
  if (!known.length) return null;
  const n = new Set(known.flatMap((a) => r[a]!.sources.map((s) => s.source))).size;
  const old = era(c.model.id, c.model.release_date ?? null);
  return `Avis des tests (${n}) : ${known.map((a) => aspectPhrase(a, r[a]!.verdict)).join(", ")}${old ? ` (tests de sa sortie, en ${old.year})` : ""}.`;
}


export function explainChoices(choices: Choice[], answers: Answers, today: Date): ChoicesExplanation {
  const p0 = answers.priorities[0];
  const n = choices.length;
  let shared: string | null = null;
  let sharedKeys: string[] = [];

  let sharedIds: string[] = [];
  if (n >= 2 && p0 === "photo") {
    const withData = choices.filter((c) => photoFeatures(c.model.specs).length);
    const lists = withData.map((c) => photoFeatures(c.model.specs));
    const common = withData.length >= 2 ? lists[0].filter((f) => lists.every((l) => hasKey(l, f.key))) : [];
    if (common.length) {
      const who = withData.length === n ? (n === 2 ? "Les deux" : `Les ${n}`) : cap(joinFr(withData.map((c) => le(c.model.name))));
      shared = `${who} disposent ${joinFr(common.map((f) => de(f.label)))}.`;
      sharedKeys = common.map((f) => f.key);
      sharedIds = withData.map((c) => c.model.id);
    }
  }
  if (n >= 2 && p0 === "longevite") {
    const ds = choices.map((c) => sec(c, today));
    if (ds.every((d) => d.monthsLeft === null && !d.announcedYears)) shared = `Aucun des ${n} ne publie de durée de correctifs de sécurité.`;
    else if (ds.every((d) => d.monthsLeft === null && d.announcedYears && d.announcedYears === ds[0].announcedYears))
      shared = `${n === 2 ? "Les deux" : `Les ${n}`} ont ${dec(ds[0].announcedYears!)} ans de correctifs annoncés, sans date de départ publiée : le temps restant reste à vérifier.`;
  }

  const items = choices.map((c, i): ChoiceExplanation => {
    const fact = priorityFact(p0, c, today);
    // Donnée absente : la phrase principale le dit déjà, pas de répétition en « limite ».
    let limit: string | null = null;
    if (p0 === "longevite" && answers.keepYears) limit = keepYearsVerdict(answers.keepYears, sec(c, today)).text;

    // Phrase principale : on n'y répète pas ce qui est déjà dit une fois pour tous.
    let lead = fact ?? NO_DATA[p0];
    if (p0 === "photo" && fact && sharedKeys.length && sharedIds.includes(c.model.id)) {
      const own = photoFeatures(c.model.specs).filter((f) => !sharedKeys.includes(f.key));
      // Le N°1 : ce qui le distingue est dit dans la comparaison au N°2, pas deux fois.
      lead = i === 0 && n >= 2 ? ""
        : own.length
        ? `Sa fiche mentionne aussi ${joinFr(own.map((f) => f.label))}.`
        : i > 0 && tiedOnPriority("photo", c, choices[0], today)
          ? photoUnknownVs(c, choices[0]).length ? `Sa fiche ne précise pas ${joinFr(photoUnknownVs(c, choices[0]))} : équipement comparable au N°1 sur le reste.` : "Même équipement photo que le N°1."
          : "";
    }
    if (p0 === "longevite" && shared) lead = "";

    if (p0 === "prix" && i > 0) lead = "";
    let versus: string | null = null;
    let behind: string | null = null;
    let others: string | null = null;
    if (i === 0 && n >= 2) {
      const twins = choices.slice(1).filter((o) => equivalent(p0, c, o, today));
      const rival = choices.find((o, k) => k > 0 && !twins.includes(o));
      versus = twins.length === n - 1 || !rival
        ? `À égalité avec ${joinFr(twins.map((o) => le(o.model.name)))} : ${twins.some((o) => datedPair(c, o)) ? "" : "même prix et "}même résultat sur tes critères.`
        : leaderWhy(p0, c, rival, answers, today);
      if (rival) others = otherDifferences(c, rival, decisiveFactors(c, rival).wins.map((w) => w.k), today);
    } else if (i >= 1) {
      const r = altWhy(p0, c, choices[0], answers, today);
      versus = r.why;
      behind = equivalent(p0, choices[0], c, today) ? null : r.behind;
      others = otherDifferences(c, choices[0], decisiveFactors(c, choices[0]).wins.map((w) => w.k), today);
    }
    if (!lead) {
      // Première phrase en tête (mise en avant), la suite en détail.
      const m = (versus ?? "").match(/^([^]+?\.)\s+([^]+)$/);
      lead = m ? m[1] : versus ?? "";
      versus = m ? m[2] : null;
    }
    return { lead, versus, behind, limit, tradeoff: tradeoff(p0, c, answers, today), press: pressLine(p0, c), others };
  });
  return { shared, items };
}


// ───────── Gamme : concessions d'une option moins chère ─────────

/** Écart minimal sur l'échelle fixe (0..1) pour parler d'une différence réelle entre deux modèles. */
export const MEANINGFUL_GAP = 0.1;

/** Qualités demandées (priorités) sur lesquelles c recule nettement face à ref : ce qu'on concède en économisant. */
export function concessions(c: Pick<Choice, "norms">, ref: Pick<Choice, "norms">, answers: Answers): Priority[] {
  return answers.priorities.filter((p) => p !== "prix" && c.norms?.[p] != null && ref.norms?.[p] != null && ref.norms[p]! - c.norms[p]! >= MEANINGFUL_GAP);
}
