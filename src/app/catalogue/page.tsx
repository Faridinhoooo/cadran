import { OFFER_MAX_AGE_DAYS } from "@/lib/engine";
import type { Metadata } from "next";
import { SegmentBadge } from "@/components/SegmentBadge";
import Link from "next/link";
import { brandAliases, brands, catalogSummaries } from "@/lib/queries";
import { searchModels } from "@/lib/search";
import { euros } from "@/lib/format";
import { shopLinks, usedLinks } from "@/lib/shop-links";
import { SEGMENT_LABELS, segmentOf } from "@/lib/chips";
import { deadline, type Deadline } from "@/lib/support";
import { Crumbs, PhotoFrame } from "@/components/ui";
import { CompareToggle, CompareTray } from "@/components/CompareTray";
import { compareByRange, familiesOf, familyById, placeModel } from "@/lib/families";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Catalogue des smartphones", description: "Les smartphones 5G proposés en France depuis 2023, rangés par marque et par gamme : caractéristiques sourcées, durée des mises à jour et prix relevés chez le vendeur quand ils sont fiables.", alternates: { canonical: "/catalogue" } };

const PAGE = 48;
type SP = Record<string, string | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const today = new Date();
  const all = catalogSummaries();
  const allBrands = brands();
  const q = sp.q ?? "";

  let list = searchModels(all, q, brandAliases());
  if (sp.marque) {
    const ids = new Set([sp.marque, ...allBrands.filter((b) => b.parent_id === sp.marque).map((b) => b.id)]);
    list = list.filter((m) => ids.has(m.brand_id));
  }
  // Les autres filtres d'abord : les compteurs de gammes portent sur les fiches réellement visibles.
  const familyCount = new Map<string, number>();
  if (sp.os === "ios" || sp.os === "android") list = list.filter((m) => m.os === sp.os);
  if (sp.forme) list = list.filter((m) => m.form_factor === sp.forme);
  if (sp.segment === "entree" || sp.segment === "milieu" || sp.segment === "haut") list = list.filter((m) => segmentOf(m.specs) === sp.segment);
  if (sp.annee) list = list.filter((m) => m.release_date?.startsWith(sp.annee!));
  if (sp.offre === "1") list = list.filter((m) => m.minNew !== null || m.minRefurb !== null);
  const max = Number(sp.max);
  if (max > 0) list = list.filter((m) => [m.minNew, m.minRefurb].some((p) => p !== null && p <= max));
  // Prix min : le prix le plus bas affiché dépasse ce montant (même règle que les catégories de l'accueil).
  const min = Number(sp.min);
  if (min > 0) list = list.filter((m) => Math.min(m.minNew ?? Infinity, m.minRefurb ?? Infinity) > min && (m.minNew !== null || m.minRefurb !== null));
  for (const m of list) { const f = placeModel(m).family?.id; if (f) familyCount.set(f, (familyCount.get(f) ?? 0) + 1); }
  if (sp.gamme) list = list.filter((m) => placeModel(m).family?.id === sp.gamme);
  if (sp.tri === "prix") list = [...list].sort((a, b) => (Math.min(a.minNew ?? 1e9, a.minRefurb ?? 1e9) - Math.min(b.minNew ?? 1e9, b.minRefurb ?? 1e9)));
  if (sp.tri === "nom") list = [...list].sort((a, b) => a.name.localeCompare(b.name, "fr"));

  const brandCount = new Map<string, number>();
  for (const m of all) brandCount.set(m.brand_id, (brandCount.get(m.brand_id) ?? 0) + 1);
  const brand = allBrands.find((b) => b.id === sp.marque);
  // Gammes de la marque choisie (et de ses sous-marques : Xiaomi → REDMI, POCO), avec le nombre de fiches visibles.
  const brandIds = sp.marque ? [sp.marque, ...allBrands.filter((b) => b.parent_id === sp.marque).map((b) => b.id)] : [];
  const brandFamilies = brandIds.flatMap((b) => familiesOf(b)).filter((f) => (familyCount.get(f.id) ?? 0) > 0);
  const serie = sp.gamme ? familyById(sp.gamme) : null;
  const parentOf = (id: string) => allBrands.find((b) => b.id === id)?.parent_id;
  // Sous-marques rangées sous leur marque mère (Xiaomi → Redmi, POCO ; Nothing → CMF)
  // Marques sans téléphone publié masquées (une marque mère reste si une sous-marque en a).
  const has = (id: string) => (brandCount.get(id) ?? 0) > 0;
  const navBrands = allBrands
    .filter((b) => !b.parent_id)
    .flatMap((b) => [b, ...allBrands.filter((c) => c.parent_id === b.id && has(c.id))])
    .filter((b) => has(b.id) || allBrands.some((c) => c.parent_id === b.id && has(c.id)));

  const brandOrder = navBrands.map((b) => b.id);
  const byRange = !sp.tri;
  // Tri par défaut : marque → gamme (ordre de présentation) → génération récente → variante. Appliqué avant la pagination.
  if (byRange) list = [...list].sort(compareByRange(brandOrder));
  const page = Math.max(1, Number(sp.page) || 1);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice((page - 1) * PAGE, page * PAGE);
  const href = (patch: SP) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    if (!("page" in patch)) p.delete("page");
    return `/catalogue?${p}`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 pb-28">
      <Crumbs items={[{ href: "/catalogue", label: "Catalogue" }, ...(brand ? [{ href: href({ gamme: undefined }), label: brand.name }] : []), ...(serie ? [{ label: serie.label }] : [])]} />
      <h1 className="display text-4xl sm:text-6xl">Catalogue</h1>
      <p className="text-muted mt-2 max-w-3xl">Les smartphones 5G proposés en France depuis 2023, rangés par marque puis par gamme. Chaque fiche publiée a une preuve de compatibilité 5G et une preuve de vente en France. Un prix n&apos;est affiché que s&apos;il est fiable : en vente, en stock, relevé il y a moins de {OFFER_MAX_AGE_DAYS} jours, pour une capacité précise.</p>

      <form action="/catalogue" method="get" className="mt-6 grid gap-3 md:grid-cols-[1fr_auto_auto_auto_auto_auto] items-end bg-panel rounded-3xl p-4" role="search">
        {sp.marque && <input type="hidden" name="marque" value={sp.marque} />}
        {sp.gamme && <input type="hidden" name="gamme" value={sp.gamme} />}
        {sp.min && <input type="hidden" name="min" value={sp.min} />}
        <label className="grid gap-1">
          <span className="text-sm font-semibold">Rechercher un modèle, une marque ou une gamme</span>
          <input name="q" defaultValue={q} placeholder="ex. Galaxy A, Redmi Note, One Plus 12" className="bg-page border border-line rounded-xl px-3 py-3" />
        </label>
        <label className="grid gap-1">
          <span className="text-sm font-semibold">Système</span>
          <select name="os" defaultValue={sp.os ?? ""} className="bg-page border border-line rounded-xl px-3 py-3">
            <option value="">Tous</option><option value="ios">iPhone (iOS)</option><option value="android">Android</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-sm font-semibold">Format</span>
          <select name="forme" defaultValue={sp.forme ?? ""} className="bg-page border border-line rounded-xl px-3 py-3">
            <option value="">Tous</option><option value="classique">Classique</option><option value="pliable">Pliable</option><option value="clapet">À clapet</option><option value="durci">Durci</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-sm font-semibold">Gamme</span>
          <select name="segment" defaultValue={sp.segment ?? ""} className="bg-page border border-line rounded-xl px-3 py-3">
            <option value="">Toutes</option><option value="entree">Entrée de gamme</option><option value="milieu">Milieu de gamme</option><option value="haut">Haut de gamme</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-sm font-semibold">Prix max (€)</span>
          <input name="max" type="number" min={0} defaultValue={sp.max} className="bg-page border border-line rounded-xl px-3 py-3 w-32" />
        </label>
        <button className="btn btn-primary">Filtrer</button>
        <div className="md:col-span-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2 min-h-[40px]"><input type="checkbox" name="offre" value="1" defaultChecked={sp.offre === "1"} className="w-5 h-5 accent-[var(--red)]" /> Avec une offre vérifiée</label>
          <label className="flex items-center gap-2">Année
            <select name="annee" defaultValue={sp.annee ?? ""} className="bg-page border border-line rounded-xl px-2 py-2">
              <option value="">Toutes</option>{["2026", "2025", "2024", "2023"].map((y) => <option key={y}>{y}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">Tri
            <select name="tri" defaultValue={sp.tri ?? ""} className="bg-page border border-line rounded-xl px-2 py-2">
              <option value="">Par gamme</option><option value="recent">Plus récents</option><option value="prix">Prix croissant</option><option value="nom">Nom</option>
            </select>
          </label>
        </div>
      </form>

      {!sp.marque && !q && (
        <section aria-labelledby="marques" className="mt-8">
          <h2 id="marques" className="display text-2xl sm:text-3xl mb-4">Les marques</h2>
          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {navBrands.filter((b) => !b.parent_id).map((b) => {
              const subs = allBrands.filter((c) => c.parent_id === b.id && has(c.id));
              const total = (brandCount.get(b.id) ?? 0) + subs.reduce((t, c) => t + (brandCount.get(c.id) ?? 0), 0);
              return (
                <li key={b.id}>
                  <Link href={href({ marque: b.id, gamme: undefined })}
                    className="group h-full min-h-[104px] bg-panel border border-line rounded-2xl px-3 py-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-text/30 hover:bg-panel-2 transition-colors">
                    <span className="text-xl sm:text-2xl font-extrabold tracking-tight leading-none group-hover:text-red">{b.name}</span>
                    <span className="text-xs text-muted">{total} modèle{total > 1 ? "s" : ""}{subs.length ? ` · avec ${subs.map((c) => c.name).join(", ")}` : ""}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[230px_minmax(0,1fr)] gap-8 items-start">
        <nav aria-label="Marques et gammes" className="text-sm">
          <h2 className="font-bold uppercase tracking-wider text-muted text-xs mb-2">Marques</h2>
          <ul className="grid grid-cols-2 lg:grid-cols-1 gap-x-4">
            <li><Link href={href({ marque: undefined, gamme: undefined })} className={`block py-1.5 ${!sp.marque ? "text-red font-bold" : "hover:text-red"}`}>Toutes ({all.length})</Link></li>
            {navBrands.map((b) => (
              <li key={b.id}>
                <Link href={href({ marque: b.id, gamme: undefined })} aria-current={sp.marque === b.id ? "true" : undefined} className={`block py-1.5 ${parentOf(b.id) ? "pl-3" : ""} ${sp.marque === b.id ? "text-red font-bold" : "hover:text-red"}`}>
                  {parentOf(b.id) ? "↳ " : ""}{b.name} <span className="text-muted">({brandCount.get(b.id) ?? 0})</span>
                </Link>
                {sp.marque === b.id && brandFamilies.length > 0 && (
                  <ul className="pl-4 border-l border-line my-1 hidden lg:block">
                    {brandFamilies.map((f) => (
                      <li key={f.id}>
                        <Link href={href({ gamme: f.id })} aria-current={sp.gamme === f.id ? "true" : undefined} className={`block py-1 ${sp.gamme === f.id ? "text-red font-bold" : "text-muted hover:text-text"}`}>
                          {f.label} ({familyCount.get(f.id)})
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <section aria-label="Résultats">
          <p className="text-sm text-muted mb-4" aria-live="polite">{list.length} modèle{list.length > 1 ? "s" : ""}{q && <> pour « {q} »</>}</p>
          {brandFamilies.length > 1 && (
            <nav aria-label="Gammes" className="lg:hidden -mx-4 px-4 mb-4 flex gap-2 overflow-x-auto no-scrollbar">
              <Link href={href({ gamme: undefined })} className={`shrink-0 px-3 py-2 min-h-[40px] rounded-full border text-sm font-semibold ${!sp.gamme ? "border-red bg-red-soft" : "border-line"}`}>Toutes les gammes</Link>
              {brandFamilies.map((f) => (
                <Link key={f.id} href={href({ gamme: f.id })} aria-current={sp.gamme === f.id ? "true" : undefined}
                  className={`shrink-0 px-3 py-2 min-h-[40px] rounded-full border text-sm font-semibold ${sp.gamme === f.id ? "border-red bg-red-soft" : "border-line"}`}>
                  {f.label} <span className="text-muted">({familyCount.get(f.id)})</span>
                </Link>
              ))}
            </nav>
          )}
          {(() => {
            // Regroupement : une section par gamme (et par marque si aucune marque n'est choisie), une sous-section par génération.
            type Group = { key: string; brand: string; family: string; famId: string | null; gens: { label: string | null; items: typeof shown }[] };
            const groups: Group[] = [];
            for (const m of shown) {
              const p = byRange ? placeModel(m) : { family: null, genLabel: null };
              const famLabel = byRange ? p.family?.label ?? `Autres modèles ${m.brand_name}` : "";
              const k = byRange ? `${m.brand_id}|${famLabel}` : "tout";
              let g = groups[groups.length - 1];
              if (!g || g.key !== k) { g = { key: k, brand: m.brand_name, family: famLabel, famId: p.family?.id ?? null, gens: [] }; groups.push(g); }
              let gen = g.gens[g.gens.length - 1];
              if (!gen || gen.label !== p.genLabel) { gen = { label: p.genLabel, items: [] }; g.gens.push(gen); }
              gen.items.push(m);
            }
            return groups.map((g, gi) => (
              <section key={g.key} aria-labelledby={`g-${gi}`} className={gi ? "mt-10" : ""} id={g.famId ? `gamme-${g.famId}` : undefined}>
                {byRange && (
                  <h2 id={`g-${gi}`} className="display text-2xl sm:text-3xl mb-3">
                    {!sp.marque || g.brand !== brand?.name ? <span className="text-muted">{g.brand} · </span> : null}{g.family}
                  </h2>
                )}
                {g.gens.map((gen, ji) => (
                  <div key={ji} className={ji ? "mt-6" : ""}>
                    {byRange && gen.label && <h3 className="text-sm font-bold uppercase tracking-wider text-muted mb-2">{gen.label}</h3>}
                    <ul className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-3 gap-4">
                      {gen.items.map((m) => {
              const sec = deadline(m.security_end, m.security_end_precision, !!m.security_end_confirmed, today);
              const best = [m.minNew !== null ? { l: "Neuf", p: m.minNew, k: m.newKind } : null, m.minRefurb !== null ? { l: "Reconditionné", p: m.minRefurb, k: m.refurbKind } : null].filter(Boolean) as { l: string; p: number; k: string | null }[];
              return (
                <li key={m.id} className="card-link group relative bg-page border border-line rounded-3xl overflow-hidden flex flex-col">
                  <PhotoFrame media={m.thumb} alt={m.name} form={m.form_factor} className="aspect-[4/3]" />
                  {m.form_factor && m.form_factor !== "classique" && (
                    <span className="absolute top-2 left-2 tag bg-page/90 text-text">{m.form_factor === "pliable" ? "Pliable" : m.form_factor === "clapet" ? "À clapet" : "Durci"}</span>
                  )}
                  <div className="p-4 flex flex-col gap-3 flex-1">
                    <div>
                      <p className="text-[11px] text-muted uppercase tracking-wider font-semibold">{m.brand_name}{placeModel(m).family ? ` · ${placeModel(m).family!.label}` : ""}</p>
                      <h4 className="font-extrabold text-xl leading-tight mt-0.5">
                        <Link href={`/telephone/${m.id}`} className="after:absolute after:inset-0 group-hover:text-red focus-visible:outline-none">{m.name}</Link>
                      </h4>
                      <p className="text-xs text-muted mt-1">{shortRelease(m.release_date)}</p>
                      {(() => {
                        const seg = segmentOf(m.specs);
                        return seg ? (
                          <SegmentBadge seg={seg} small />
                        ) : null;
                      })()}
                    </div>
                    <div className="min-h-[52px]">
                      {best.length ? (
                        best.map((b) => (
                          <p key={b.l} className="flex items-baseline justify-between gap-2">
                            <span className="text-xs text-muted">{b.l} dès</span>
                            <span className="text-right">
                              <span className="text-lg font-extrabold tabular-nums">{euros(b.p)}</span>
                              <span className={`block text-[11px] font-semibold ${b.k === "total" ? "text-ok" : "text-warn"}`}>{b.k === "total" ? "frais inclus" : b.k === "depart" ? "prix de départ" : "hors frais · livraison à vérifier"}</span>
                            </span>
                          </p>
                        ))
                      ) : m.priceNote ? (
                        <div className="text-sm">
                          <p className="text-warn font-semibold">
                            {m.priceNote.kind === "rupture" ? `En rupture chez ${m.priceNote.seller}` : m.priceNote.kind === "depart" ? "Prix « à partir de » seulement" : "Prix à actualiser"}
                          </p>
                          <p className="text-xs text-muted mt-0.5 tabular-nums">
                            {m.priceNote.kind === "depart" ? `Dès ${euros(m.priceNote.price)}, capacité non précisée` : `Dernier prix relevé : ${euros(m.priceNote.price)}`}
                          </p>
                          <a href={shopLinks(m.brand_name, m.name)[0].url} target="_blank" rel="noopener noreferrer nofollow"
                            className="relative z-10 text-xs font-semibold underline underline-offset-2 hover:text-red">
                            Voir les prix ailleurs ↗<span className="sr-only"> (nouvel onglet)</span>
                          </a>
                        </div>
                      ) : (
                        <div className="text-sm">
                          <p className="text-muted font-semibold">Prix non relevé ici</p>
                          <span className="relative z-10 flex flex-wrap gap-x-3 text-xs font-semibold">
                            <a href={shopLinks(m.brand_name, m.name)[0].url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-red">
                              Prix neufs ↗<span className="sr-only"> sur Google Shopping (nouvel onglet)</span>
                            </a>
                            <a href={usedLinks(m.brand_name, m.name)[0].url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-red">
                              En reconditionné ↗<span className="sr-only"> sur Back Market (nouvel onglet)</span>
                            </a>
                          </span>
                        </div>
                      )}
                    </div>
                    {(() => {
                      const keys = keyFacts(m.reliable, m.storages);
                      return keys.length ? (
                        <ul className="flex flex-wrap gap-1.5 text-xs">
                          {keys.map((k) => <li key={k} className="px-2 py-1 bg-page border border-line rounded-xl">{k}</li>)}
                        </ul>
                      ) : null;
                    })()}
                    <p className="mt-auto pt-3 border-t border-line text-xs text-muted">
                      {(m.supportLevel === "officiel" || m.supportLevel === "autorise") && (sec.state === "en_cours" || sec.state === "dernier_jour")
                        ? <>Correctifs {securityShort(sec)}</>
                        : "Caractéristiques, suivi et sources détaillés sur la fiche"}
                    </p>
                    <div className="relative z-10"><CompareToggle id={m.id} name={m.name} /></div>
                  </div>
                </li>
              );
                      })}
                    </ul>
                  </div>
                ))}
              </section>
            ));
          })()}
          {pages > 1 && (
            <nav aria-label="Pagination" className="flex flex-wrap gap-2 mt-6">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={href({ page: String(n) })} aria-current={n === page ? "page" : undefined} className={`min-w-[44px] min-h-[44px] grid place-items-center border ${n === page ? "border-red text-red font-bold" : "border-line"}`}>{n}</Link>
              ))}
            </nav>
          )}
        </section>
      </div>
      <CompareTray />
    </div>
  );
}

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
function shortRelease(d: string | null) {
  if (!d) return "Date de sortie non renseignée";
  if (/^\d{4}$/.test(d)) return `Sortie ${d} (mondiale)`;
  return `Sortie ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)} (mondiale)`;
}
function securityShort(d: Deadline) {
  if (d.state === "inconnue") return "Fin non annoncée";
  if (d.state === "periode_terminee") return "Période terminée";
  if (d.state === "support_termine") return "Support terminé";
  return `${d.precision === "mois" ? "jusqu'en" : "jusqu'au"} ${d.dateLabel}`;
}

/** Deux ou trois caractéristiques issues d'une source officielle, sinon rien (le détail est sur la fiche). */
function keyFacts(r: Record<string, unknown>, storages: number[]): string[] {
  const out: string[] = [];
  if (typeof r.screen_in === "number") out.push(`Écran ${String(r.screen_in).replace(".", ",")}″`);
  if (typeof r.battery_mah === "number") out.push(`${r.battery_mah} mAh`);
  else if (typeof r.chip === "string") out.push(r.chip);
  if (typeof r.weight_g === "number") out.push(`${String(r.weight_g).replace(".", ",")} g`);
  const st = storages.filter((g) => g > 0);
  if (out.length < 3 && st.length) out.push(st.map((g) => (g >= 1024 ? `${g / 1024} To` : `${g} Go`)).join(" / "));
  return out.slice(0, 3);
}
