// Recherche vocale : transforme une phrase libre (« un téléphone avec une bonne batterie, moins de 400 € »)
// en réponses du questionnaire. Aucune réponse n'est inventée : ce qui n'est pas entendu reste à sa valeur
// par défaut, exactement comme une question laissée sans préférence dans le questionnaire.
import type { Answers, Condition, Priority, SizePref, UseCase } from "./engine";
import { BUDGET_MAX, BUDGET_MIN, cents } from "./money";

export interface VoiceBrand {
  id: string;
  name: string;
  parent_id?: string | null;
  aliases?: string[];
}

export interface Understood {
  /** Libellé affiché : « Budget », « Priorités »… */
  label: string;
  value: string;
}

export interface VoiceParse {
  /** Réponses complètes, prêtes pour /resultats ; null tant qu'aucun budget valable n'a été entendu. */
  answers: Answers | null;
  /** Réponses partielles (sans budget valable), pour préremplir le questionnaire. */
  partial: Partial<Answers>;
  understood: Understood[];
  /** Raison pour laquelle le budget manque ou est refusé. */
  budgetIssue: string | null;
}

/** Minuscules, sans accents ni ponctuation ; « € » devient « euros », « 1 200 » devient « 1200 ». */
export function normalizeSpoken(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(\d)[\s  .](?=\d{3}\b)/g, "$1") // séparateur de milliers
    .replace(/(\d),(\d{1,2})\b/g, "$1.$2") // décimales françaises
    .replace(/€/g, " euros ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const WORD_VALUES: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30,
  quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000,
};
// Une suite de mots n'est convertie que si elle contient un de ces mots : « un téléphone neuf » reste intact.
const BIG = new Set(["vingt", "vingts", "trente", "quarante", "cinquante", "soixante", "cent", "cents", "mille"]);

function wordsValue(words: string[]): number {
  let total = 0;
  let current = 0;
  for (const w of words) {
    if (w === "et") continue;
    const v = WORD_VALUES[w];
    if (v === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (v === 100) current = (current || 1) * 100;
    else if (v === 20 && current % 100 > 0 && current % 100 < 10) current = current - (current % 100) + (current % 100) * 20; // quatre-vingt
    else current += v;
  }
  return total + current;
}

/** Remplace les nombres écrits en lettres (« quatre cents », « mille deux cents ») par des chiffres. */
export function wordsToDigits(text: string): string {
  const tokens = text.split(" ");
  const out: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    if (!(tokens[i] in WORD_VALUES)) {
      out.push(tokens[i++]);
      continue;
    }
    let j = i;
    const run: string[] = [];
    while (j < tokens.length && (tokens[j] in WORD_VALUES || (tokens[j] === "et" && run.length && tokens[j + 1] in WORD_VALUES))) run.push(tokens[j++]);
    if (run.some((w) => BIG.has(w))) out.push(String(wordsValue(run)));
    else out.push(...run);
    i = j;
  }
  return out.join(" ");
}

const NOT_MONEY = /^(go|gb|giga|gigas|gigaoctets?|to|tb|mo|g|pouces?|mah|mp|mpx|megapixels?|hz|w|watts?|ans?|mois|pourcents?|fois|heures?|h|jours?)\b/;
const BUDGET_BEFORE = /(moins de|max|maximum|jusqu a|budget|budget de|budget max|budget maximum|pas plus de|sous|en dessous de|autour de|environ|aux alentours de|dans les|a peu pres|vers|de|pour|a)$/;

function findBudget(t: string): number | null {
  const range = t.match(/entre (\d+(?:\.\d+)?) (?:euros? )?et (\d+(?:\.\d+)?)(?! ?(?:go|gb|to|pouces?|mah|hz)\b)/);
  if (range) return Number(range[2]);
  const withUnit = t.match(/(\d+(?:\.\d+)?) ?(?:euros?|eur|balles)\b/);
  if (withUnit) return Number(withUnit[1]);
  const re = /\d+(?:\.\d+)?/g;
  for (let m; (m = re.exec(t)); ) {
    const after = t.slice(m.index + m[0].length).trim();
    const before = t.slice(0, m.index).trim();
    if (NOT_MONEY.test(after) || /^ ?g\b/.test(t.slice(m.index + m[0].length))) continue;
    // Sans « euros », un petit nombre (« mon fils de 12 ans ») n'est jamais pris pour un budget.
    if (BUDGET_BEFORE.test(before) && Number(m[0]) >= BUDGET_MIN) return Number(m[0]);
  }
  return null;
}

const PRIORITY_RULES: [Priority, RegExp][] = [
  ["autonomie", /\b(batterie|autonomie|endurant|endurance|tient (bien |longtemps |toute )?(la )?journee|charge qui tient)/],
  ["photo", /\b(photos?|selfies?|cameras?)\b/],
  ["video", /\b(filmer|videos?|stabilisation)\b/],
  ["jeux", /\b(jeux|jeu|gaming|gamer|jouer|joueur|joueuse)\b/],
  ["fluidite", /\b(fluide|fluidite|rapide|puissant|puissance|performant|performances?|reactif|ne rame pas|qui rame pas)\b/],
  ["ecran", /\b((beau|bel|bon|joli|superbe|magnifique|tres bon) ecran|ecran (de qualite|lumineux|oled|amoled|magnifique|superbe)|qualite d ecran|qualite de l ecran)\b/],
  ["longevite", /\b(longtemps|le garder|durable|duree de vie|mises? a jour|plusieurs annees|des annees)\b/],
  ["resistance", /\b(resistant|resistante|robuste|solide|incassable|chutes?|tombe)\b/],
  ["prix", /\b(pas cher|pas trop cher|moins cher|petit prix|economique|bon marche|meilleur prix|prix le plus bas|bon rapport qualite prix)\b/],
];

const PRIORITY_LABEL: Record<Priority, string> = {
  autonomie: "batterie", photo: "photo", video: "vidéo", jeux: "jeux", fluidite: "fluidité", ecran: "écran",
  une_main: "à une main", longevite: "le garder longtemps", resistance: "résistance", prix: "prix le plus bas",
};
const CONDITION_LABEL: Record<Condition, string> = { neuf: "neuf", reconditionne: "reconditionné", occasion: "occasion" };
const SIZE_LABEL: Record<SizePref, string> = { compact: "compact", standard: "standard", grand: "grand écran", pliable: "pliable" };
const USE_LABEL: Record<UseCase, string> = {
  photo: "photos", video: "vidéo", jeux: "jeux", media: "vidéos et réseaux sociaux", travail: "travail", appels: "appels et messages",
};

const NEG = /(pas de|pas d|pas un|pas une|pas|sauf|sans|surtout pas|aucun|evite|evitez|eviter|hors|autre que|pas chez)$/;
const negated = (t: string, index: number) => NEG.test(t.slice(Math.max(0, index - 24), index).trim());

/** Position de la première occurrence d'un mot entier, ou -1. */
function wordIndex(t: string, word: string): number {
  const m = new RegExp(`(^| )${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`).exec(t);
  return m ? m.index + m[1].length : -1;
}

export function parseSpoken(input: string, brands: VoiceBrand[]): VoiceParse {
  const base = normalizeSpoken(input);
  const t = wordsToDigits(base);
  const understood: Understood[] = [];
  const partial: Partial<Answers> = {};

  // Budget
  let budgetIssue: string | null = null;
  const raw = findBudget(t);
  if (raw == null) budgetIssue = "Je n'ai pas entendu de budget. Dis par exemple « moins de 400 euros ».";
  else if (raw < BUDGET_MIN || raw > BUDGET_MAX)
    budgetIssue = `J'ai entendu ${raw.toLocaleString("fr-FR")} € : le budget doit être compris entre ${BUDGET_MIN} € et ${BUDGET_MAX.toLocaleString("fr-FR")} €.`;
  else partial.budget = cents(raw) / 100;
  if (partial.budget) understood.push({ label: "Budget", value: `${partial.budget.toLocaleString("fr-FR")} € maximum` });

  // Système et marques
  const iphoneAt = Math.max(wordIndex(t, "iphone"), wordIndex(t, "apple"), wordIndex(t, "ios"));
  const androidAt = wordIndex(t, "android");
  const prefers = (at: number) => /(plutot|de preference|idealement|si possible)( un| une| d| de)?$/.test(t.slice(Math.max(0, at - 24), at).trim());
  if (iphoneAt >= 0 && negated(t, iphoneAt)) partial.os = "android";
  else if (androidAt >= 0 && negated(t, androidAt)) partial.os = "ios";
  else if (iphoneAt >= 0 && androidAt < 0) {
    if (prefers(iphoneAt)) {
      partial.os = "any";
      partial.osPref = "ios";
    }
    else partial.os = "ios";
  } else if (androidAt >= 0 && iphoneAt < 0) {
    if (prefers(androidAt)) {
      partial.os = "any";
      partial.osPref = "android";
    }
    else partial.os = "android";
  }
  if (partial.os === "ios") understood.push({ label: "Système", value: "iPhone uniquement" });
  else if (partial.os === "android") understood.push({ label: "Système", value: "Android uniquement" });
  else if (partial.osPref) understood.push({ label: "Système", value: partial.osPref === "ios" ? "plutôt iPhone" : "plutôt Android" });

  const include = new Set<string>();
  const exclude = new Set<string>();
  for (const b of brands) {
    if (b.id === "apple") continue; // traité par le système
    const names = [b.name, ...(b.aliases ?? [])].map(normalizeSpoken).filter((n) => n.length >= 3);
    const at = Math.min(...names.map((n) => wordIndex(base, n)).filter((i) => i >= 0));
    if (!Number.isFinite(at)) continue;
    const family = [b.id, ...brands.filter((c) => c.parent_id === b.id).map((c) => c.id)];
    for (const id of family) (negated(base, at) ? exclude : include).add(id);
  }
  // Une sous-marque citée seule ne réintroduit pas sa marque mère (« un Redmi » ≠ « un Xiaomi »).
  const nameOf = (id: string) => brands.find((b) => b.id === id)?.name ?? id;
  const shown = (ids: Set<string>) => [...ids].filter((id) => { const p = brands.find((b) => b.id === id)?.parent_id; return !p || !ids.has(p); }).map(nameOf);
  // « un Samsung ou un iPhone » : les deux marques, sans réserver la recherche à l'iPhone.
  if (include.size && partial.os === "ios") {
    include.add("apple");
    delete partial.os;
    understood.splice(understood.findIndex((u) => u.label === "Système"), 1);
  }
  if (include.size) {
    partial.includeBrands = [...include];
    understood.push({ label: include.size > 1 ? "Marques" : "Marque", value: shown(include).join(", ") });
  }
  if (exclude.size) {
    partial.excludeBrands = [...exclude];
    understood.push({ label: "Sauf", value: shown(exclude).join(", ") });
  }

  // État
  const conditions: Condition[] = [];
  if (/\b(peu importe l etat|n importe quel etat|l etat importe peu)\b/.test(t)) conditions.push("neuf", "reconditionne", "occasion");
  else {
    const notNew = /\b(pas (forcement |obligatoirement |besoin d un )?neuf)\b/.test(t);
    if (!notNew && /\b(neuf|neuve|neufs|neuves)\b/.test(t.replace(/\bremis a neuf\b/g, " "))) conditions.push("neuf");
    if (/\b(reconditionnes?|reconditionnees?|recond|refurb|remis a neuf)\b/.test(t) || notNew) conditions.push("reconditionne");
    if (/\b(occasion|seconde main|d occaz|occaz)\b/.test(t) || notNew) conditions.push("occasion");
  }
  if (conditions.length) {
    partial.conditions = [...new Set(conditions)];
    understood.push({ label: "État", value: partial.conditions.length === 3 ? "peu importe" : partial.conditions.map((c) => CONDITION_LABEL[c]).join(" ou ") });
  }

  // Usages (préférences qui changent l'ordre, n'excluent rien)
  const usages: UseCase[] = [];
  const watchVideos = /\b(regarder|voir|mater) (des |les |beaucoup de )?(videos|series|films)|netflix|youtube|tiktok|instagram|reseaux sociaux|facebook\b/.test(t);
  if (watchVideos) usages.push("media");
  if (/\b(travail|boulot|professionnel|mails?|e mails?|teletravail)\b/.test(t)) usages.push("travail");
  if (/\b(appels?|appeler|telephoner|sms|textos?)\b/.test(t)) usages.push("appels");
  if (usages.length) {
    partial.usages = usages;
    understood.push({ label: "Usages", value: usages.map((u) => USE_LABEL[u]).join(", ") });
  }

  // Priorités, dans l'ordre où elles sont dites, 3 maximum
  const tNoMedia = watchVideos ? t.replace(/\b(regarder|voir|mater) (des |les |beaucoup de )?videos/g, " ") : t;
  // « une batterie qui tient longtemps » parle de batterie ; « un téléphone qui dure longtemps », de longévité.
  const tPrio = tNoMedia.replace(/\b(qui )?(tient|tienne|tenir|dure|durer) (bien |tres |super )?longtemps\b/g, (m, _q, _v, _a, at: number) =>
    /\b(batterie|autonomie|charge)\b/.test(tNoMedia.slice(Math.max(0, at - 25), at)) ? " batterie " : " longtemps ");
  const tNoSize = tPrio.replace(/\b(petit|grand) ecran\b/g, " ");
  const found = PRIORITY_RULES
    .map(([p, re]) => [p, (p === "ecran" ? tNoSize : tPrio).search(re)] as const)
    .filter(([, i]) => i >= 0)
    .sort((a, b) => a[1] - b[1])
    .map(([p]) => p)
    .slice(0, 3);
  if (found.length) {
    partial.priorities = found;
    understood.push({ label: found.length > 1 ? "Priorités" : "Priorité", value: found.map((p, i) => (found.length > 1 ? `${i + 1}. ` : "") + PRIORITY_LABEL[p]).join(" · ") });
  }

  // Format
  let size: SizePref | null = null;
  if (/\b(pliable|pliant|pliables|se plie|clapet|fold|flip)\b/.test(t)) size = "pliable";
  else if (/\b(compact|compacts|petit (telephone|format|modele|ecran|smartphone)|petite taille|a une main|d une main|tient dans la (main|poche))\b/.test(t)) size = "compact";
  else if (/\b(grand ecran|grands ecrans|grand (telephone|format|modele|smartphone)|grande taille|ecran large)\b/.test(t)) size = "grand";
  if (size) {
    partial.size = size;
    understood.push({ label: "Format", value: SIZE_LABEL[size] });
  }

  // Exigences : seulement ce qui est dit explicitement
  const req: string[] = [];
  if (/\b5 ?g\b/.test(base)) { partial.need5g = true; req.push("5G"); }
  if (/\be ?sim\b/.test(base)) { partial.esim = true; req.push("eSIM"); }
  if (/\b(double sim|dual sim|deux (cartes )?sim|2 (cartes )?sim)\b/.test(t)) { partial.needDualSim = true; req.push("double SIM"); }
  if (/\b(etanche|etanches|waterproof|ip ?6[78]|resiste a l eau|resistant a l eau)\b/.test(t)) { partial.needWater = true; req.push("étanche"); }
  if (/\b(sans fil|induction|qi)\b/.test(t) && /\b(charge|recharge|chargement|rechargement|induction|qi)\b/.test(t)) { partial.needWireless = true; req.push("recharge sans fil"); }
  const storage = t.match(/(\d+) ?(go|gb|giga|gigas|gigaoctets?|to|tb)\b/);
  if (storage) {
    const gb = Number(storage[1]) * (/^(to|tb)$/.test(storage[2]) ? 1024 : 1);
    if ([32, 64, 128, 256, 512, 1024, 2048].includes(gb)) { partial.minStorage = gb; req.push(`${gb >= 1024 ? `${gb / 1024} To` : `${gb} Go`} minimum`); }
  }
  if (req.length) understood.push({ label: "Indispensable", value: req.join(", ") });

  // Pour qui
  if (/\b(enfant|mon fils|ma fille|ado|adolescente?|collegienn?e?|mon gamin|ma gamine)\b/.test(t)) partial.forWho = "enfant";
  else if (/\b(senior|seniors|personne agee|grand mere|grand pere|grands parents|mamie|papi|papy)\b/.test(t)) partial.forWho = "senior";
  if (partial.forWho) understood.push({ label: "Pour", value: partial.forWho === "enfant" ? "un enfant" : "une personne âgée" });

  const answers: Answers | null = partial.budget
    ? {
        budget: partial.budget,
        conditions: partial.conditions ?? ["neuf", "reconditionne", "occasion"],
        priorities: partial.priorities ?? ["prix"],
        os: partial.os ?? "any",
        osPref: partial.osPref ?? null,
        includeBrands: partial.includeBrands ?? [],
        excludeBrands: partial.excludeBrands ?? [],
        usages: partial.usages ?? [],
        size: partial.size ?? null,
        need5g: !!partial.need5g,
        esim: !!partial.esim,
        needDualSim: !!partial.needDualSim,
        needWater: !!partial.needWater,
        needWireless: !!partial.needWireless,
        minStorage: partial.minStorage ?? null,
        forWho: partial.forWho ?? null,
      }
    : null;
  return { answers, partial, understood, budgetIssue };
}
