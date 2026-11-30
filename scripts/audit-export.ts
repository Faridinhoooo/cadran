/**
 * Livrables de l'audit du catalogue (outil local, lecture seule de data/catalog.db) :
 *  - audit/catalogue-audit.csv : une ligne par modèle audité (fiches du catalogue, ajouts, refus, pistes absentes) ;
 *  - audit/rapport-avant-apres.md : avant/après par marque et par gamme.
 * Usage : npx tsx scripts/audit-export.ts
 */
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { placeModel } from "../src/lib/families";
import { excludedBrands } from "../src/lib/brand-policy";
import { normalize } from "../src/lib/text";

const SITE = "https://pickjust.vercel.app/telephone/";
const db = new DatabaseSync("data/catalog.db", { readOnly: true });
const proofs = JSON.parse(fs.readFileSync("data/sources/catalog-proofs.json", "utf8")) as {
  additions: { id: string }[]; rejected: { id: string; name: string; decision: string; reason: string; url: string; checked: string }[];
};
const added = new Set(proofs.additions.map((a) => a.id));

type Row = { id: string; brand_id: string; brand: string; name: string; release_date: string | null; decision: string; public: number; reason: string | null;
  net5g: string | null; net5g_url: string | null; net5g_source: string | null; net5g_checked: string | null; fr_kind: string | null; fr_url: string | null; fr_date: string | null; model_code: string | null; missing: string | null };
const rows = db.prepare(`SELECT m.id, m.brand_id, b.name brand, m.name, m.release_date, a.* FROM models m JOIN brands b ON b.id=m.brand_id
  JOIN catalog_audit a ON a.model_id=m.id WHERE m.is_test=0`).all() as unknown as Row[];

// État initial (exporté avant toute modification).
const initial = fs.readFileSync("audit/etat-initial.csv", "utf8").replace(/^﻿/, "").trim().split(/\r?\n/).slice(1)
  .map((l) => l.split(";")).map((c) => ({ id: c[0], brand_id: c[2], name: c[5], offers: Number(c[10]) || 0 }));
const initialIds = new Set(initial.map((r) => r.id));

const variantOf = (brand_id: string, name: string) => {
  const p = placeModel({ brand_id, name });
  const base = p.genLabel ?? "";
  const rest = base && name.startsWith(base) ? name.slice(base.length).trim() : "";
  return rest || (base && name === base ? "standard" : "");
};
const cell = (v: unknown) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

const out: string[][] = [];
const head = ["marque", "gamme", "nom", "variante", "decision", "raison", "source_5g", "source_france", "type_preuve_france", "date_preuve_france", "code_modele", "url_pickjust", "reste_a_verifier", "origine"];
for (const r of rows) {
  const fam = placeModel(r).family?.label ?? "";
  const g5 = r.net5g === "oui" || r.net5g === "non" ? `${r.net5g === "oui" ? "5G" : "pas de 5G"} : ${r.net5g_source ?? ""} ${r.net5g_url ?? ""} (vérifié ${r.net5g_checked ?? "?"})`.trim() : "";
  const fr = r.fr_url ? `${r.fr_url}` : "";
  out.push([r.brand, fam, r.name, variantOf(r.brand_id, r.name), r.decision, r.reason ?? "", g5, fr, r.fr_kind ?? "", r.fr_date ?? "", r.model_code ?? "",
    r.public ? SITE + r.id : "", r.missing ?? "", added.has(r.id) ? "nouvelle fiche 5G validée" : initialIds.has(r.id) ? "fiche existante" : "fiche existante (créée par l'import)"]);
}
for (const r of proofs.rejected) out.push([r.name.split(" ")[0] === "iPhone" ? "Apple" : "", "", r.name, "", r.decision, r.reason, `pas de 5G : ${r.url} (vérifié ${r.checked})`, "", "", "", "", "", "", "référence refusée (non ajoutée)"]);

// Pistes absentes du catalogue : noms relevés dans l'open data ANFR (2023+) et listes Recommerce. Aucune n'est ajoutée sans preuves.
const known = new Map<string, string>();
const brandWords = /\b(samsung|galaxy|apple|google|xiaomi|honor|oppo|realme|oneplus|sony|nothing|asus|nokia|vivo|mi)\b/g;
// L'année entre parenthèses ne distingue que l'iPhone SE ; ailleurs (« REDMI A5 (2025) ») elle est ignorée.
const key = (s: string) => normalize(/\bSE\b/.test(s) ? s : s.replace(/\(20\d\d\)/, "")).replace(brandWords, "").replace(/\b5g\b/g, "").replace(/\s+/g, "");
for (const r of db.prepare("SELECT id, name, brand_id FROM models WHERE is_test=0").all() as { id: string; name: string; brand_id: string }[]) known.set(key(r.name), r.id);
const excluded = excludedBrands();
const inScope = new Set((db.prepare("SELECT id FROM brands").all() as { id: string }[]).map((b) => b.id));
const leads: { name: string; source: string }[] = [];
if (fs.existsSync("audit/_anfr-noms.txt")) for (const l of fs.readFileSync("audit/_anfr-noms.txt", "utf8").split(/\r?\n/)) { const [y, n] = l.split("\t"); if (n) leads.push({ name: n.trim(), source: `ANFR, données ouvertes DAS (${y})` }); }
for (const n of ["iPhone 11 Pro Max", "iPhone 11 Pro", "iPhone 11", "iPhone XR", "iPhone X", "iPhone 8", "iPhone 7 Plus", "iPhone 7", "Galaxy S20", "Galaxy S10", "Galaxy S10 Lite", "Galaxy Note 20", "Galaxy Note 20 Ultra", "Galaxy A90", "HONOR Magic4 Pro", "HONOR 70"])
  leads.push({ name: n, source: "Recommerce (reconditionné, France)" });
const seen = new Set<string>();
for (const l of leads) {
  const k = key(l.name); if (seen.has(k)) continue; seen.add(k);
  const first = normalize(l.name).split(" ")[0];
  const brand = /iphone/.test(first) ? "apple" : /galaxy/.test(first) ? "samsung" : first === "xiaomi" && /redmi/i.test(l.name) ? "redmi" : first === "xiaomi" && /poco/i.test(l.name) ? "poco" : first;
  const id = known.get(k);
  const [decision, reason] = id ? ["déjà présent", `fiche ${id}`]
    : excluded.has(brand) || (/\bCMF\b/i.test(l.name) && excluded.has("cmf")) ? ["hors périmètre", "marque exclue du site"]
    : !inScope.has(brand) ? ["hors périmètre", "marque absente du catalogue"]
    : /^iPhone (X|XR|8|7)/.test(l.name) || /S10|Note 20|A90|S20$/.test(l.name) ? ["hors périmètre", "sorti avant 2023 ; proposition en France depuis 2023 non prouvée pour une variante 5G"]
    : ["preuve manquante", "absent du catalogue : variante, preuve 5G du réseau et preuve France à établir avant ajout"];
  out.push([l.name.split(" ")[0], "", l.name, "", decision, reason, "", l.source, "", "", "", id ? SITE + id : "", decision === "preuve manquante" ? "code modèle ; 5G (rubrique réseau) ; présence en France depuis 2023" : "", "piste hors catalogue"]);
}
fs.writeFileSync("audit/catalogue-audit.csv", "﻿" + [head, ...out].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n");

// Rapport avant / après par marque puis gamme.
type Agg = { before: number; beforeOffer: number; pub: number; g4: number; pending: number; added: number };
const agg = new Map<string, Map<string, Agg>>();
const get = (b: string, f: string) => { if (!agg.has(b)) agg.set(b, new Map()); const m = agg.get(b)!; if (!m.has(f)) m.set(f, { before: 0, beforeOffer: 0, pub: 0, g4: 0, pending: 0, added: 0 }); return m.get(f)!; };
const brandName = new Map((db.prepare("SELECT id, name FROM brands").all() as { id: string; name: string }[]).map((b) => [b.id, b.name]));
for (const r of initial) { const a = get(r.brand_id, placeModel(r).family?.label ?? "Autres"); a.before++; if (r.offers > 0) a.beforeOffer++; }
for (const r of rows) { const a = get(r.brand_id, placeModel(r).family?.label ?? "Autres"); if (r.public) a.pub++; else if (r.decision === "4G uniquement") a.g4++; else a.pending++; if (added.has(r.id)) a.added++; }
const tot = { before: 0, beforeOffer: 0, pub: 0, g4: 0, pending: 0, added: 0 };
let md = `# Audit du catalogue PickJust : avant / après\n\nGénéré le ${new Date().toISOString().slice(0, 10)} par \`scripts/audit-export.ts\`. « Avant » = état exporté avant l'audit (\`audit/etat-initial.csv\`). « Publiées » = preuve 5G de la variante + preuve de présence en France depuis le 01/01/2023.\n\n`;
const brands = [...agg.keys()].sort((a, b) => [...agg.get(b)!.values()].reduce((s, x) => s + x.before, 0) - [...agg.get(a)!.values()].reduce((s, x) => s + x.before, 0));
for (const b of brands) {
  md += `## ${brandName.get(b) ?? b}\n\n| Gamme | Fiches avant | dont avec offre | Publiées après | 4G uniquement (retirées) | Preuve manquante (audit) | Nouvelles fiches |\n|---|---:|---:|---:|---:|---:|---:|\n`;
  for (const [f, a] of agg.get(b)!) { md += `| ${f} | ${a.before} | ${a.beforeOffer} | ${a.pub} | ${a.g4} | ${a.pending} | ${a.added} |\n`; for (const k of Object.keys(tot) as (keyof Agg)[]) tot[k] += a[k]; }
  md += "\n";
}
md += `## Total\n\n${tot.before} fiches avant (${tot.beforeOffer} avec offre) → ${tot.pub} publiées, ${tot.g4} retirées (4G uniquement), ${tot.pending} en attente de preuve, ${tot.added} nouvelles fiches 5G validées.\n`;
fs.writeFileSync("audit/rapport-avant-apres.md", md);
console.log(`${out.length} lignes CSV ; total`, tot);
