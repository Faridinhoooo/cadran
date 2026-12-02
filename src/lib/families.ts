// Gammes commerciales par marque : SOURCE UNIQUE pour les sections du catalogue, les filtres, les compteurs et la
// navigation mobile. L'ordre des familles est un choix de présentation (ex. Samsung : Z → S → A → XCover), pas un
// classement de performances. Dans une famille : générations de la plus récente à la plus ancienne, puis variantes
// dans un ordre fixe (Ultra, Pro Max, Pro+, Pro, +, modèle de base, FE, Lite, e…). Aucune variante n'est créée :
// seules les fiches réellement présentes sont rangées.

export interface Family {
  /** Identifiant stable, utilisé dans l'adresse (?gamme=). */
  id: string;
  brand: string;
  label: string;
  /** Le nom du modèle (sans la marque) appartient-il à cette famille ? */
  match: RegExp;
  /** Numéro de génération, lu dans le nom (« Galaxy S24 FE » → 24). */
  gen?: (name: string) => number | null;
  /** Libellé d'une génération (« Galaxy S24 »). */
  genLabel?: (gen: number, name: string) => string;
}

const num = (re: RegExp) => (name: string) => {
  const m = name.match(re);
  return m ? Number(m[1]) : null;
};
const roman: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };

/** Ordre des familles, marque par marque. La première famille dont le motif correspond l'emporte. */
export const FAMILIES: Family[] = [
  // ───── Samsung : Z → S → A → XCover (choix de présentation)
  { id: "samsung-z-fold", brand: "samsung", label: "Galaxy Z Fold", match: /\bZ (Fold|TriFold)/i, gen: num(/Fold\s?(\d+)/i), genLabel: (g) => `Galaxy Z Fold${g}` },
  { id: "samsung-z-flip", brand: "samsung", label: "Galaxy Z Flip", match: /\bZ Flip/i, gen: num(/Flip\s?(\d+)/i), genLabel: (g) => `Galaxy Z Flip${g}` },
  { id: "samsung-s", brand: "samsung", label: "Galaxy S", match: /\bGalaxy S\d/i, gen: num(/\bS(\d{2})/i), genLabel: (g) => `Galaxy S${g}` },
  { id: "samsung-a", brand: "samsung", label: "Galaxy A", match: /\bGalaxy A\d/i, gen: num(/\bA(\d)\d/), genLabel: (g) => `Galaxy A${g}x` },
  { id: "samsung-xcover", brand: "samsung", label: "Galaxy XCover", match: /XCover/i, gen: num(/XCover\s?(\d+)/i), genLabel: (g) => `Galaxy XCover${g}` },
  { id: "samsung-m", brand: "samsung", label: "Galaxy M", match: /\bGalaxy M\d/i, gen: num(/\bM(\d{2})/i), genLabel: (g) => `Galaxy M${g}` },

  // ───── Apple : générations, SE et pliable à part
  { id: "apple-iphone-pliable", brand: "apple", label: "iPhone pliable", match: /iPhone (Duo|Fold)/i },
  { id: "apple-iphone-se", brand: "apple", label: "iPhone SE", match: /iPhone SE/i, gen: num(/\((\d{4})\)/) },
  { id: "apple-iphone", brand: "apple", label: "iPhone", match: /iPhone (\d|Air)/i, gen: (n) => num(/iPhone (\d+)/i)(n) ?? (/iPhone Air/i.test(n) ? 17 : null), genLabel: (g) => `iPhone ${g}` },

  // ───── Google : une génération regroupe a, base, Pro, Pro XL et Fold
  { id: "google-pixel", brand: "google", label: "Pixel", match: /Pixel/i, gen: (n) => num(/Pixel (\d+)/i)(n) ?? (/Pixel Fold/i.test(n) ? 7 : null), genLabel: (g) => `Pixel ${g}` },

  // ───── Xiaomi, REDMI, POCO : trois navigations distinctes
  { id: "xiaomi-numerotee", brand: "xiaomi", label: "Xiaomi (série numérotée)", match: /^Xiaomi \d+(?!T)\b/i, gen: num(/Xiaomi (\d+)/i), genLabel: (g) => `Xiaomi ${g}` },
  { id: "xiaomi-t", brand: "xiaomi", label: "Xiaomi série T", match: /^Xiaomi \d+T/i, gen: num(/Xiaomi (\d+)T/i), genLabel: (g) => `Xiaomi ${g}T` },
  { id: "xiaomi-mix", brand: "xiaomi", label: "Xiaomi MIX", match: /MIX/i },
  { id: "redmi-note", brand: "redmi", label: "REDMI Note", match: /REDMI Note/i, gen: num(/Note (\d+)/i), genLabel: (g) => `REDMI Note ${g}` },
  { id: "redmi-numerotee", brand: "redmi", label: "REDMI (série numérotée)", match: /^REDMI \d+(?!C)\b/i, gen: num(/REDMI (\d+)/i), genLabel: (g) => `REDMI ${g}` },
  { id: "redmi-c", brand: "redmi", label: "REDMI C", match: /^REDMI \d+C/i, gen: num(/REDMI (\d+)C/i), genLabel: (g) => `REDMI ${g}C` },
  { id: "redmi-a", brand: "redmi", label: "REDMI A", match: /^REDMI A\d/i, gen: num(/REDMI A(\d+)/i), genLabel: (g) => `REDMI A${g}` },
  { id: "poco-f", brand: "poco", label: "POCO F", match: /^POCO F\d/i, gen: num(/POCO F(\d+)/i), genLabel: (g) => `POCO F${g}` },
  { id: "poco-x", brand: "poco", label: "POCO X", match: /^POCO X\d/i, gen: num(/POCO X(\d+)/i), genLabel: (g) => `POCO X${g}` },
  { id: "poco-m", brand: "poco", label: "POCO M", match: /^POCO M\d/i, gen: num(/POCO M(\d+)/i), genLabel: (g) => `POCO M${g}` },
  { id: "poco-c", brand: "poco", label: "POCO C", match: /^POCO C\d/i, gen: num(/POCO C(\d)/i), genLabel: (g) => `POCO C${g}x` },

  // ───── OPPO
  { id: "oppo-find-x", brand: "oppo", label: "OPPO Find X", match: /Find X/i, gen: num(/Find X(\d+)/i), genLabel: (g) => `Find X${g}` },
  { id: "oppo-find-n", brand: "oppo", label: "OPPO Find N", match: /Find N/i, gen: num(/Find N(\d+)/i), genLabel: (g) => `Find N${g}` },
  { id: "oppo-reno", brand: "oppo", label: "OPPO Reno", match: /Reno/i, gen: num(/Reno ?(\d+)/i), genLabel: (g) => `Reno${g}` },
  // OPPO A : la numérotation (A5, A58, A98…) ne suit pas les générations : tri par date de sortie.
  { id: "oppo-a", brand: "oppo", label: "OPPO A", match: /OPPO A\d/i },

  // ───── HONOR
  { id: "honor-magic-v", brand: "honor", label: "HONOR Magic V (pliables)", match: /Magic V/i, gen: num(/Magic V(\d+)/i), genLabel: (g) => `Magic V${g}` },
  { id: "honor-magic", brand: "honor", label: "HONOR Magic", match: /Magic\d/i, gen: num(/Magic(\d+)/i), genLabel: (g) => `Magic${g}` },
  { id: "honor-numerotee", brand: "honor", label: "HONOR (série numérotée)", match: /^HONOR \d+/i, gen: num(/HONOR (\d+)/i), genLabel: (g) => `HONOR ${g}` },
  { id: "honor-x", brand: "honor", label: "HONOR X", match: /^HONOR X\d/i, gen: num(/HONOR X(\d)/i), genLabel: (g) => `HONOR X${g}` },

  // ───── realme
  { id: "realme-gt", brand: "realme", label: "realme GT", match: /realme GT/i, gen: num(/GT (\d+)/i), genLabel: (g) => `realme GT ${g}` },
  { id: "realme-numerotee", brand: "realme", label: "realme (série numérotée)", match: /^realme \d+/i, gen: num(/realme (\d+)/i), genLabel: (g) => `realme ${g}` },
  { id: "realme-p", brand: "realme", label: "realme P", match: /^realme P\d/i, gen: num(/realme P(\d+)/i), genLabel: (g) => `realme P${g}` },
  { id: "realme-note", brand: "realme", label: "realme Note", match: /realme Note/i, gen: num(/Note (\d+)/i), genLabel: (g) => `realme Note ${g}` },
  { id: "realme-c", brand: "realme", label: "realme C", match: /^realme C\d/i, gen: num(/realme C(\d+)/i), genLabel: (g) => `realme C${g}` },

  // ───── OnePlus
  { id: "oneplus-numerotee", brand: "oneplus", label: "OnePlus (série numérotée)", match: /^OnePlus \d+(?!R)\b/i, gen: num(/OnePlus (\d+)/i), genLabel: (g) => `OnePlus ${g}` },
  { id: "oneplus-r", brand: "oneplus", label: "OnePlus série R", match: /^OnePlus \d+R/i, gen: num(/OnePlus (\d+)R/i), genLabel: (g) => `OnePlus ${g}R` },
  { id: "oneplus-open", brand: "oneplus", label: "OnePlus Open", match: /OnePlus Open/i },
  { id: "oneplus-nord", brand: "oneplus", label: "OnePlus Nord", match: /Nord(?! CE)/i, gen: num(/Nord (\d+)/i), genLabel: (g) => `Nord ${g}` },
  { id: "oneplus-nord-ce", brand: "oneplus", label: "OnePlus Nord CE", match: /Nord CE/i, gen: num(/Nord CE ?(\d+)/i), genLabel: (g) => `Nord CE${g}` },

  // ───── Nothing, ASUS, Sony, Nokia, vivo
  { id: "nothing-phone", brand: "nothing", label: "Nothing Phone", match: /Phone/i, gen: num(/Phone \((\d+)/i), genLabel: (g) => `Phone (${g})` },
  { id: "asus-rog", brand: "asus", label: "ROG Phone", match: /ROG Phone/i, gen: num(/ROG Phone (\d+)/i), genLabel: (g) => `ROG Phone ${g}` },
  { id: "asus-zenfone", brand: "asus", label: "Zenfone", match: /Zenfone/i, gen: num(/Zenfone (\d+)/i), genLabel: (g) => `Zenfone ${g}` },
  { id: "sony-xperia-1", brand: "sony", label: "Xperia 1", match: /Xperia 1 /i, gen: (n) => roman[n.match(/Xperia 1 ([IVX]+)/i)?.[1]?.toUpperCase() ?? ""] ?? null, genLabel: (_g, n) => n.replace(/^Sony /, "") },
  { id: "sony-xperia-5", brand: "sony", label: "Xperia 5", match: /Xperia 5 /i, gen: (n) => roman[n.match(/Xperia 5 ([IVX]+)/i)?.[1]?.toUpperCase() ?? ""] ?? null, genLabel: (_g, n) => n.replace(/^Sony /, "") },
  { id: "sony-xperia-10", brand: "sony", label: "Xperia 10", match: /Xperia 10 /i, gen: (n) => roman[n.match(/Xperia 10 ([IVX]+)/i)?.[1]?.toUpperCase() ?? ""] ?? null, genLabel: (_g, n) => n.replace(/^Sony /, "") },
  { id: "nokia-xr", brand: "nokia", label: "Nokia XR", match: /Nokia XR/i },
  { id: "nokia-g", brand: "nokia", label: "Nokia G", match: /Nokia G\d/i },
  { id: "nokia-c", brand: "nokia", label: "Nokia C", match: /Nokia C\d/i },
  { id: "vivo-x", brand: "vivo", label: "vivo X", match: /vivo X\d/i, gen: num(/vivo X(\d+)/i), genLabel: (g) => `vivo X${g}` },
  { id: "vivo-v", brand: "vivo", label: "vivo V", match: /vivo V\d/i, gen: num(/vivo V(\d+)/i), genLabel: (g) => `vivo V${g}` },
  { id: "vivo-y", brand: "vivo", label: "vivo Y", match: /vivo Y\d/i, gen: num(/vivo Y(\d+)/i), genLabel: (g) => `vivo Y${g}` },
];

/** Ordre des variantes dans une génération (plus petit = plus haut). Modèle de base = 50. */
const VARIANTS: [RegExp, number][] = [
  [/TriFold/i, 1], [/Special Edition|RSR|Porsche/i, 2], [/Ultimate/i, 3], [/Pro Max|Pro XL/i, 5], [/Ultra/i, 6], [/Pro\+|Pro Plus/i, 8],
  [/Pro Fold/i, 9], [/\bPro\b/i, 10], [/\+|\bPlus\b/i, 20], [/\bEdge\b|\bAir\b/i, 30], [/\bOpen\b/i, 31], [/\bFE\b/i, 60], [/\bT\b|\dT\b/i, 62],
  [/\bLite\b/i, 70], [/\bSmart\b/i, 72], [/\d+e\b|\ba\b|\d+a\b/i, 75], [/\bs\b|\d+s\b/i, 76], [/\bx\b|\d+x\b/i, 77],
];

export function variantRank(name: string): number {
  // « 5G » n'est pas une variante de gamme : la version 5G suit la version 4G du même nom.
  const n = name.replace(/\s+5G$/i, "");
  const v = VARIANTS.find(([re]) => re.test(n));
  return (v ? v[1] : 50) + (/\s+5G$/i.test(name) ? 0.1 : 0);
}

export interface Placement {
  family: Family | null;
  gen: number | null;
  genLabel: string | null;
}

/** Famille, génération et libellé de génération d'un modèle. Sans famille connue : « Autres modèles ». */
export function placeModel(m: { brand_id: string; name: string }): Placement {
  const family = FAMILIES.find((f) => f.brand === m.brand_id && f.match.test(m.name)) ?? null;
  const gen = family?.gen?.(m.name) ?? null;
  return { family, gen, genLabel: family && gen !== null && family.genLabel ? family.genLabel(gen, m.name) : null };
}

export const familiesOf = (brand: string) => FAMILIES.filter((f) => f.brand === brand);
export const familyById = (id: string) => FAMILIES.find((f) => f.id === id) ?? null;

/**
 * Tri du catalogue par défaut : marque (ordre donné), famille (ordre de présentation), génération la plus récente
 * d'abord, puis variante. Les modèles sans famille connue viennent en fin de marque.
 */
export function compareByRange<T extends { brand_id: string; name: string; release_date?: string | null }>(brandOrder: string[]) {
  const famIndex = new Map(FAMILIES.map((f, i) => [f.id, i]));
  return (a: T, b: T) => {
    const ba = brandOrder.indexOf(a.brand_id), bb = brandOrder.indexOf(b.brand_id);
    if (ba !== bb) return (ba < 0 ? 1e6 : ba) - (bb < 0 ? 1e6 : bb);
    const pa = placeModel(a), pb = placeModel(b);
    const fa = pa.family ? famIndex.get(pa.family.id)! : 1e6, fb = pb.family ? famIndex.get(pb.family.id)! : 1e6;
    if (fa !== fb) return fa - fb;
    const ga = pa.gen ?? -1, gb = pb.gen ?? -1;
    if (ga !== gb) return gb - ga;
    // Famille sans générations (OPPO A, Nokia…) : la plus récente d'abord.
    if (pa.gen === null && pb.gen === null && (a.release_date ?? "") !== (b.release_date ?? "")) return (b.release_date ?? "").localeCompare(a.release_date ?? "");
    // Galaxy A : même génération de numéro (A5x…), du plus récent au plus ancien modèle.
    const na = Number(a.name.match(/\d+/)?.[0] ?? 0), nb = Number(b.name.match(/\d+/)?.[0] ?? 0);
    if (na !== nb) return nb - na;
    const va = variantRank(a.name), vb = variantRank(b.name);
    if (va !== vb) return va - vb;
    return (b.release_date ?? "").localeCompare(a.release_date ?? "") || a.name.localeCompare(b.name, "fr");
  };
}
