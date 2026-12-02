/**
 * Collecte LOCALE de preuves pour l'audit « 5G proposé en France » (npx tsx scripts/proofs.ts <étape>).
 * Écrit dans data/sources/catalog-proofs.json (versionné) : chaque preuve garde son lien et sa date ; rien n'est publié
 * sans les deux preuves (scripts/audit.ts). Lecture modérée des pages (pause entre deux requêtes), aucun texte copié.
 *
 *   apple    : fiches techniques Apple (support.apple.com) → rubrique réseau, 5G ; codes modèle de la page d'identification
 *   google   : fiches Google Store → rubrique réseau, 5G
 *   recommerce : page du reconditionneur Recommerce pour le modèle exact → proposé en France (reconditionné)
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { flatText } from "./official";
import { normalize } from "../src/lib/text";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
const FILE = path.join(process.cwd(), "data", "sources", "catalog-proofs.json");
const today = new Date().toISOString().slice(0, 10);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const get = async (url: string) => {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(45_000) });
  return { status: r.status, url: r.url, html: r.ok ? await r.text() : "" };
};
const key = (s: string) => normalize(s).replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "");

type Entry = { net5g?: Record<string, unknown>; france?: Record<string, unknown>; code?: string; note?: string; decision?: string; duplicateOf?: string };
const data = JSON.parse(fs.readFileSync(FILE, "utf8")) as { _about: string; models: Record<string, Entry> };
const save = () => fs.writeFileSync(FILE, JSON.stringify(data, null, 1) + "\n");
// Ouverte à la première requête : importer ce fichier (tests) ne demande pas la base.
let _db: DatabaseSync | null = null;
const db = { prepare: (sql: string) => (_db ??= new DatabaseSync("data/catalog.db", { readOnly: true })).prepare(sql) };
// Lues à la première utilisation (et non à l'import) : le test de cellular5G tourne sans base, comme en CI.
type Row = { id: string; brand_id: string; name: string };
type AuditRow = { model_id: string; net5g: string; fr_kind: string | null };
let _models: Row[] | null = null;
let _audit: Map<string, AuditRow> | null = null;
const models = () => (_models ??= db.prepare("SELECT id, brand_id, name FROM models WHERE is_test=0").all() as Row[]);
const audit = () => (_audit ??= new Map((db.prepare("SELECT model_id, net5g, fr_kind FROM catalog_audit").all() as AuditRow[]).map((r) => [r.model_id, r])));

/** Rubrique réseau d'une fiche : 5G mobile explicite (jamais le Wi-Fi 5 GHz ni le nom du modèle). */
export function cellular5G(text: string): boolean | null {
  const t = text.replace(/Wi[‑-]?Fi[^|]*/gi, " ");
  if (/\b5G\s*(NR|\(sub|sub[‑-]?6|SA|NSA|\|)|\bNR\s*:?\s*n\d+|\bn\d{1,2}\/n\d{1,2}|Bandes? 5G|5G\s*:/i.test(t)) return true;
  return null;
}

async function apple() {
  const page = await get("https://support.apple.com/fr-fr/108044");
  const blocks = page.html.split(/<h2[^>]*>/).slice(1);
  for (const b of blocks) {
    const name = b.slice(0, b.indexOf("</h2>")).replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    const id = b.match(/href="https:\/\/support\.apple\.com\/(?:fr-fr\/)?(\d+)"/)?.[1];
    const kb = b.match(/href="https:\/\/support\.apple\.com\/kb\/(SP\d+)/)?.[1];
    const link = id ? `https://support.apple.com/fr-fr/${id}` : kb ? `https://support.apple.com/kb/${kb}?locale=fr_FR` : null;
    const codes = [...b.replace(/&nbsp;/g, " ").matchAll(/\bA\d{4}\b/g)].map((m) => m[0]);
    const year = Number(b.replace(/&nbsp;/g, " ").match(/commercialisation\s*:\s*(\d{4})/)?.[1] ?? 0);
    const target = name === "iPhone Air" ? "iPhone 17 Air" : name;
    let m = models().find((x) => x.brand_id === "apple" && key(x.name) === key(target));
    if (!link || !/^iPhone/.test(name)) continue;
    // iPhone absent du catalogue, sorti depuis 2020 (5G possible) : candidat à l'ajout s'il est proposé en France.
    if (!m && year >= 2020) {
      const label = name.replace(/\s*\(3e génération\)/, " (2022)").replace(/\s*\(2e génération\)/, " (2020)");
      const addId = "apple-" + label.toLowerCase().replace(/[()]/g, "").replace(/\s+/g, "-");
      const adds = ((data as { additions?: Record<string, unknown>[] }).additions ??= []);
      if (!adds.some((x) => x.id === addId))
        adds.push({ id: addId, brand: "apple", brandName: "Apple", name: label, series: /SE/.test(label) ? "iPhone SE" : `iPhone ${label.match(/iPhone (\d+)/)?.[1]}`, form: "classique", os: "ios", release: String(year), source: link });
      m = { id: addId, brand_id: "apple", name: label };
    }
    if (!m) continue;
    const spec = await get(link);
    const text = flatText(spec.html);
    const g5 = /5G \(sub[‑-]?6 GHz|5G \(sub‑6|5G NR|\b5G\b[^|]{0,40}(sub|mmWave)/i.test(text) || /Réseaux cellulaires[^]{0,600}5G/i.test(text);
    data.models[m.id] = { ...data.models[m.id], code: codes.join(", ") || data.models[m.id]?.code };
    if (g5) data.models[m.id].net5g = { value: true, url: link, source: "Apple — caractéristiques techniques (rubrique réseaux cellulaires)", checked: today, code: codes.join(", ") };
    console.log(m.id, g5 ? "5G ✓" : "5G ?", link, codes.join(","));
    await pause(400);
  }
}

async function google() {
  for (const m of models().filter((x) => x.brand_id === "google" && audit().get(x.id)?.net5g !== "oui")) {
    const slug = m.name.toLowerCase().replace(/\s+/g, "_");
    const url = `https://store.google.com/fr/product/${slug}_specs?hl=fr`;
    const p = await get(url);
    const text = flatText(p.html);
    const ok = p.status === 200 && /Réseau|Connectivité/i.test(text) && /\b5G\b/.test(text.slice(text.search(/Réseau et connectivité|Réseaux|Connectivité/i)));
    if (ok) data.models[m.id] = { ...data.models[m.id], net5g: { value: true, url, source: "Google Store — caractéristiques techniques (rubrique réseau)", checked: today } };
    console.log(m.id, p.status, ok ? "5G ✓" : "—");
    await pause(500);
  }
}

/** Slug Recommerce : « Galaxy S22+ » → galaxy-s22-plus ; « iPhone 13 » → iphone-13. */
export function recommerceSlug(brand: string, name: string): string {
  return name.replace(new RegExp(`^${brand}\\s+`, "i"), "").replace(/\+/g, " plus").toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Recommerce (reconditionneur français) : on part de SA liste de modèles par marque, puis on lit la page du modèle.
 * Une page est retenue seulement si son titre désigne UNE variante sans ambiguïté : « Galaxy A14 » est refusé quand le
 * catalogue contient à la fois un Galaxy A14 (4G) et un Galaxy A14 5G, car la page ne dit pas laquelle est vendue.
 */
async function recommerce() {
  const lists: [string, string[]][] = [["iphone-reconditionne", ["apple"]], ["samsung", ["samsung"]], ["google", ["google"]], ["honor", ["honor"]], ["xiaomi", ["xiaomi", "redmi", "poco"]]];
  const strip = (s: string) => key(s.replace(/^(Samsung|Apple|Google|HONOR|Xiaomi)\s+/i, ""));
  for (const [path_, brands] of lists) {
    const list = await get(`https://www.recommerce.com/fr/les-telephones-reconditionnes/${path_}`);
    const slugs = [...new Set([...list.html.matchAll(new RegExp(`/fr/les-telephones-reconditionnes/${path_}/([a-z0-9-]+)`, "g"))].map((m) => m[1]))];
    for (const slug of slugs) {
      const url = `https://www.recommerce.com/fr/les-telephones-reconditionnes/${path_}/${slug}`;
      const p = await get(url);
      const title = (p.html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "").replace(/&#43;|&plus;/g, "+");
      const named = title.replace(/\s*reconditionn[ée].*$/i, "").replace(/\s*-\s*.*$/, "").trim();
      const t = strip(named === "iPhone Air" ? "iPhone 17 Air" : named);
      const candidates = models().filter((m) => brands.includes(m.brand_id) && (strip(m.name) === t || strip(m.name.replace(/\s+5G$/i, "")) === t));
      // Ambiguïté 4G / 5G : la page ne précise pas la variante → aucune preuve.
      if (candidates.length !== 1) { console.log(slug, "→", candidates.length ? `ambigu (${candidates.map((c) => c.id).join(", ")})` : `aucun modèle (${named})`); await pause(500); continue; }
      const m = candidates[0];
      if (p.status === 200) data.models[m.id] = { ...data.models[m.id], france: { kind: "reconditionneur (Recommerce, France)", url, checked: today, date: today } };
      console.log(slug, "→", m.id, p.status === 200 ? "France ✓" : p.status);
      await pause(500);
    }
  }
}

/**
 * Page d'aide officielle « Caractéristiques techniques matérielles des téléphones Pixel » : une section par modèle,
 * y compris les anciens. 5G retenue si la section du modèle exact mentionne la 5G dans sa partie réseau.
 */
async function googleHelp() {
  const url = "https://support.google.com/pixelphone/answer/7158570?hl=fr";
  const p = await get(url);
  const text = flatText(p.html);
  const sections = text.split(/\| Caractéristiques techniques du /).slice(1).map((s) => ({ name: s.slice(0, s.indexOf("|")).trim(), body: s.slice(0, 20000) }));
  const want = [...models().filter((m) => m.brand_id === "google"), ...["Pixel 6", "Pixel 6 Pro", "Pixel 6a", "Pixel 7", "Pixel 7 Pro"].map((n) => ({ id: `google-${n.toLowerCase().replace(/\s+/g, "-")}`, brand_id: "google", name: n }))];
  for (const m of want) {
    const s = sections.find((x) => key(x.name) === key(m.name));
    if (!s) { console.log(m.id, "section absente"); continue; }
    const net = s.body.slice(Math.max(0, s.body.search(/Réseau|Connectivité|Cellulaire|Bandes/i)));
    const ok = /\b5G\b/.test(net) && /(NR|Sub[‑-]?6|n\d{1,2}\b|5G SA|5G NSA|5G\s*:)/i.test(net);
    if (ok) {
      if (!models().some((x) => x.id === m.id)) {
        const adds = ((data as { additions?: Record<string, unknown>[] }).additions ??= []);
        if (!adds.some((x) => x.id === m.id)) adds.push({ id: m.id, brand: "google", brandName: "Google", name: m.name, series: /a$/.test(m.name) ? "Pixel a" : "Pixel", form: "classique", os: "android", release: null, source: url });
      }
      data.models[m.id] = { ...data.models[m.id], net5g: { value: true, url, source: `Google — aide Pixel, « Caractéristiques techniques du ${s.name} » (rubrique réseau)`, checked: today } };
    }
    console.log(m.id, ok ? "5G ✓" : "5G ?");
  }
}

/**
 * ANFR, contrôles DAS (Licence Ouverte) : l'agence prélève des téléphones sur le marché français. Un prélèvement daté
 * depuis le 01/01/2023 prouve que la variante a été proposée en France. Rattachement par code modèle (exact) ou par nom
 * unique dans la marque ; jamais par proximité.
 */
async function anfr() {
  const r = await fetch("https://data.anfr.fr/d4c/api/records/1.0/search/?dataset=das-telephonie-mobile&rows=5000&sort=-date_prelevement", { headers: { "User-Agent": UA, Referer: "https://data.anfr.fr/" } });
  const recs = ((await r.json()) as { records: { fields: { marque: string; modele: string; date_prelevement: string; rapports?: string } }[] }).records.map((x) => x.fields);
  const brandOf: Record<string, string[]> = { samsung: ["samsung"], apple: ["apple"], google: ["google"], xiaomi: ["xiaomi", "redmi", "poco"], redmi: ["redmi"], poco: ["poco"], oppo: ["oppo"], oneplus: ["oneplus"], honor: ["honor"], realme: ["realme"], sony: ["sony"], nothing: ["nothing"], asus: ["asus"], vivo: ["vivo"], nokia: ["nokia"], hmd: ["nokia"] };
  const codes = new Map<string, string>(); // code de base → modèle
  for (const row of db.prepare("SELECT value, model_id FROM product_ids WHERE scheme='mpn'").all() as { value: string; model_id: string }[]) {
    const base = row.value.toUpperCase().match(/^SM-?([A-Z]\d{3}[A-Z])/)?.[1];
    if (base) codes.set(`SM${base}`, row.model_id);
  }
  for (const [id, e] of Object.entries(data.models)) for (const c of String(e.code ?? "").split(/,\s*/)) if (c) codes.set(c.toUpperCase().replace(/[^A-Z0-9]/g, ""), id);
  let n = 0;
  for (const f of recs) {
    if (!f.date_prelevement || f.date_prelevement < "2023-01-01") continue;
    const brands = brandOf[(f.marque ?? "").toLowerCase().split(/\s/)[0]] ?? [];
    if (!brands.length) continue;
    const inPar = [...(f.modele ?? "").matchAll(/\(([^)]+)\)/g)].flatMap((m) => m[1].split(/[\/,]| - /)).map((c) => c.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""));
    let id: string | undefined;
    for (const c of inPar) { id = codes.get(c) ?? codes.get(c.replace(/DSN?$|DS$/, "")); if (id) break; }
    if (!id) {
      // Noms ANFR sans marque (« XPERIA 5V », « MAGIC 7 PRO ») : marque retirée des deux côtés. Correspondance exacte
      // d'abord ; une version sans « 5G » n'est acceptée que si elle ne laisse qu'un seul modèle possible.
      const bare = (s: string) => key(s.replace(/\([^)]*\)/g, " ").replace(/\b(samsung|galaxy|sony|oneplus|nothing|vivo|nokia|oppo|honor|realme|asus|xiaomi|google|apple)\b/gi, " "));
      const name = bare(f.modele ?? "");
      const pool = models().filter((m) => brands.includes(m.brand_id));
      let cands = pool.filter((m) => bare(m.name) === name);
      if (!cands.length) cands = pool.filter((m) => bare(m.name.replace(/\s+5G$/i, "")) === name.replace(/5g$/, ""));
      if (cands.length === 1) id = cands[0].id;
    }
    if (!id || data.models[id]?.france) continue;
    const url = f.rapports?.startsWith("http") ? f.rapports : `https://data.anfr.fr/`;
    data.models[id] = { ...data.models[id], france: { kind: "contrôle ANFR (prélevé sur le marché français)", url, date: f.date_prelevement, checked: today, source: `${f.marque} ${f.modele}` } };
    n++;
    console.log(id, "←", f.marque, f.modele, f.date_prelevement);
  }
  console.log(n, "preuves ANFR ajoutées sur", recs.length, "fiches");
}

/**
 * Boutique officielle Xiaomi France : le modèle a des variantes mises en vente (prix) dans le catalogue de la boutique.
 * Plus fort qu'une simple page technique : c'est une offre du constructeur en France.
 */
async function xiaomiStore() {
  const todo = models().filter((m) => ["xiaomi", "redmi", "poco"].includes(m.brand_id) && !audit().get(m.id)?.fr_kind && !data.models[m.id]?.france);
  for (const m of todo) {
    const tag = m.id.replace(/^(xiaomi|redmi|poco)-/, (x) => (x === "xiaomi-" ? "xiaomi-" : x)).replace(/^xiaomi-xiaomi-/, "xiaomi-");
    const r = await fetch(`https://ams-go.buy.mi.com/fr/v2/item/productdetail?from=pc&tag=${tag}`, { headers: { "User-Agent": UA, Referer: "https://www.mi.com/fr/" } });
    const j = (await r.json().catch(() => null)) as { data?: { item_detail?: { spu_list?: { item_list?: { item_name: string; price: number; is_sale: boolean }[] }[] } } } | null;
    const items = (j?.data?.item_detail?.spu_list ?? []).flatMap((s) => s.item_list ?? []).filter((i) => i.price > 0);
    const named = items.filter((i) => key(i.item_name).startsWith(key(m.name)));
    if (named.length) data.models[m.id] = { ...data.models[m.id], france: { kind: "boutique officielle (Xiaomi France)", url: `https://www.mi.com/fr/product/${tag}/buy/`, checked: today, date: today } };
    console.log(m.id, tag, named.length ? `France ✓ (${named.length} variantes)` : `— ${items.length} articles`);
    await pause(400);
  }
}

// Outil local : ne s'exécute que lancé directement (les tests importent seulement cellular5G).
if (/proofs\.ts$/.test(process.argv[1] ?? "")) {
  const step = process.argv[2];
  const steps: Record<string, () => Promise<void>> = { apple, google, googleHelp, recommerce, anfr, xiaomiStore };
  if (!steps[step]) { console.log("étapes :", Object.keys(steps).join(", ")); process.exit(1); }
  steps[step]().then(save);
}
