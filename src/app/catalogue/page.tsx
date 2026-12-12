import {Favorites,Favorite} from "@/components/StudioControls";
import { OFFER_MAX_AGE_DAYS } from "@/lib/engine";
import type { Metadata } from "next";
import Link from "next/link";
import { brandAliases, brands, catalogSummaries, type ModelSummary } from "@/lib/queries";
import { searchModels } from "@/lib/search";
import { euros } from "@/lib/format";
import { SEGMENT_LABELS, segmentOf } from "@/lib/chips";
import { Crumbs } from "@/components/ui";
import { PhoneVisual } from "@/components/PhoneVisual";
import { ScrollToResults } from "@/components/ScrollToResults";
import { cardVisual } from "@/lib/visual";
import { CompareToggle, CompareTray } from "@/components/CompareTray";
import { compareByRange, familiesOf, familyById, placeModel } from "@/lib/families";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Catalogue des smartphones", description: "Les smartphones vendus en France encore suivis au moins 24 mois, rangés par marque et par gamme : caractéristiques sourcées, durée des correctifs de sécurité et prix relevés chez le vendeur quand ils sont fiables.", alternates: { canonical: "/catalogue" } };

const PAGE = 96;
type SP = Record<string, string | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const all = catalogSummaries();
  const allBrands = brands();
  const q = sp.q ?? "";

  // Recherche et filtres d'abord, marque ensuite : tous les compteurs (marques, gammes, total) portent sur les mêmes fiches.
  let list = searchModels(all, q, brandAliases());
  if (sp.os === "ios" || sp.os === "android") list = list.filter((m) => m.os === sp.os);
  if (sp.forme) list = list.filter((m) => m.form_factor === sp.forme);
  if (sp.segment === "entree" || sp.segment === "milieu" || sp.segment === "haut") list = list.filter((m) => segmentOf(m.specs) === sp.segment);
  // Réseau : « 5g » = compatibilité 5G prouvée ; « 4g » = 4G uniquement prouvée. Une donnée inconnue ne passe dans aucun des deux.
  if (sp.reseau === "5g") list = list.filter((m) => m.net5g === "oui");
  if (sp.reseau === "4g") list = list.filter((m) => m.net5g === "non");
  if (sp.annee) list = list.filter((m) => m.release_date?.startsWith(sp.annee!));
  if (sp.offre === "1") list = list.filter((m) => m.minNew !== null || m.minRefurb !== null);
  if (sp.offre === "neuf") list = list.filter((m) => m.minNew !== null);
  if (sp.offre === "reconditionne") list = list.filter((m) => m.minRefurb !== null);
  // Prix max : seuls les modèles avec un prix fiable peuvent le respecter (un modèle sans prix n'est jamais « dans le budget »).
  const max = Number(sp.max);
  if (max > 0) list = list.filter((m) => [m.minNew, m.minRefurb].some((p) => p !== null && p <= max));
  // Prix min : le prix le plus bas affiché dépasse ce montant (même règle que les catégories de l'accueil).
  const min = Number(sp.min);
  if (min > 0) list = list.filter((m) => Math.min(m.minNew ?? Infinity, m.minRefurb ?? Infinity) > min && (m.minNew !== null || m.minRefurb !== null));
  // Compteur d'une marque = ce qu'affiche sa sélection : la marque et ses sous-marques (Xiaomi = Xiaomi + REDMI + POCO).
  const parentId = (id: string) => allBrands.find((b) => b.id === id)?.parent_id ?? null;
  const brandCount = new Map<string, number>();
  for (const m of list) {
    brandCount.set(m.brand_id, (brandCount.get(m.brand_id) ?? 0) + 1);
    const pa = parentId(m.brand_id);
    if (pa) brandCount.set(pa, (brandCount.get(pa) ?? 0) + 1);
  }
  const filteredTotal = list.length;
  if (sp.marque) {
    const ids = new Set([sp.marque, ...allBrands.filter((b) => b.parent_id === sp.marque).map((b) => b.id)]);
    list = list.filter((m) => ids.has(m.brand_id));
  }
  const brandTotal = list.length;
  const familyCount = new Map<string, number>();
  for (const m of list) { const f = placeModel(m).family?.id; if (f) familyCount.set(f, (familyCount.get(f) ?? 0) + 1); }
  if (sp.gamme) list = list.filter((m) => placeModel(m).family?.id === sp.gamme);
  if (sp.tri === "prix") list = [...list].sort((a, b) => (Math.min(a.minNew ?? 1e9, a.minRefurb ?? 1e9) - Math.min(b.minNew ?? 1e9, b.minRefurb ?? 1e9)));
  if (sp.tri === "nom") list = [...list].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  if (sp.tri === "recent") list = [...list].sort((a, b) => (b.release_date ?? "").localeCompare(a.release_date ?? ""));

  // Présence dans le menu : sur le catalogue entier (une marque ne disparaît pas parce qu'un filtre la vide).
  const publishedCount = new Map<string, number>();
  for (const m of all) publishedCount.set(m.brand_id, (publishedCount.get(m.brand_id) ?? 0) + 1);
  const brand = allBrands.find((b) => b.id === sp.marque);
  // Gammes de la marque choisie (et de ses sous-marques : Xiaomi → REDMI, POCO), avec le nombre de fiches visibles.
  const brandIds = sp.marque ? [sp.marque, ...allBrands.filter((b) => b.parent_id === sp.marque).map((b) => b.id)] : [];
  const brandFamilies = brandIds.flatMap((b) => familiesOf(b)).filter((f) => (familyCount.get(f.id) ?? 0) > 0);
  const serie = sp.gamme ? familyById(sp.gamme) : null;
  const parentOf = (id: string) => allBrands.find((b) => b.id === id)?.parent_id;
  // Sous-marques rangées sous leur marque mère (Xiaomi → Redmi, POCO ; Nothing → CMF)
  // Marques sans téléphone publié masquées (une marque mère reste si une sous-marque en a).
  const has = (id: string) => (publishedCount.get(id) ?? 0) > 0;
  const navBrands = allBrands
    .filter((b) => !b.parent_id)
    .flatMap((b) => [b, ...allBrands.filter((c) => c.parent_id === b.id && has(c.id))])
    .filter((b) => has(b.id) || allBrands.some((c) => c.parent_id === b.id && has(c.id)));
  const years = [...new Set(all.map((m) => m.release_date?.slice(0, 4)).filter((y): y is string => !!y && /^\d{4}$/.test(y)))].sort().reverse();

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
  const active = ["os", "forme", "segment", "reseau", "annee", "offre", "max", "tri"].filter((k) => sp[k]).length;
  const select = "bg-page border border-line rounded-lg px-2.5 py-2 text-sm min-h-[40px]";

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 pb-28">
      <Crumbs items={[{ href: "/catalogue", label: "Catalogue" }, ...(brand ? [{ href: href({ gamme: undefined }), label: brand.name }] : []), ...(serie ? [{ label: serie.label }] : [])]} />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <h1 className="display text-3xl sm:text-5xl">{brand ? brand.name : "Catalogue"}{serie ? <span className="text-muted"> · {serie.label}</span> : null}</h1>
        <p className="text-sm text-muted" aria-live="polite">{list.length} modèle{list.length > 1 ? "s" : ""}{q && <> pour « {q} »</>}</p>
      </div>
      <Favorites /><p className="hidden sm:block text-sm text-muted mt-1 max-w-3xl">Smartphones vendus en France, encore suivis au moins 24 mois par des correctifs de sécurité démontrés. Un prix n&apos;apparaît que s&apos;il est fiable (en vente, en stock, relevé il y a moins de {OFFER_MAX_AGE_DAYS} jours, capacité précise).</p>

      {/* Recherche rapide et filtres : une seule ligne défilante sur mobile. */}
      <form action="/catalogue" method="get" role="search" className="mt-4 bg-panel rounded-2xl p-2.5 grid gap-2">
        {sp.marque && <input type="hidden" name="marque" value={sp.marque} />}
        {sp.gamme && <input type="hidden" name="gamme" value={sp.gamme} />}
        {sp.min && <input type="hidden" name="min" value={sp.min} />}
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="sr-only">Rechercher un modèle, une marque ou une gamme</span>
            <input name="q" defaultValue={q} placeholder="Rechercher : Galaxy A, Redmi Note, Pixel 9…" className="w-full bg-page border border-line rounded-lg px-3 py-2 min-h-[40px]" />
          </label>
          <button className="btn btn-primary !min-h-[40px] !py-2 !px-4 text-sm">Rechercher</button>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-2.5 px-2.5 items-center md:flex-wrap md:overflow-visible">
          <select name="os" defaultValue={sp.os ?? ""} aria-label="Système" className={select}>
            <option value="">Système</option><option value="ios">iPhone (iOS)</option><option value="android">Android</option>
          </select>
          <select name="reseau" defaultValue={sp.reseau ?? ""} aria-label="Réseau" className={select}>
            <option value="">Réseau</option><option value="5g">5G</option><option value="4g">4G uniquement</option>
          </select>
          <select name="segment" defaultValue={sp.segment ?? ""} aria-label="Gamme de prix" className={select}>
            <option value="">Gamme</option><option value="entree">{SEGMENT_LABELS.entree}</option><option value="milieu">{SEGMENT_LABELS.milieu}</option><option value="haut">{SEGMENT_LABELS.haut}</option>
          </select>
          <select name="forme" defaultValue={sp.forme ?? ""} aria-label="Format" className={select}>
            <option value="">Format</option><option value="classique">Classique</option><option value="pliable">Pliable</option><option value="clapet">À clapet</option><option value="durci">Durci</option>
          </select>
          <select name="offre" defaultValue={sp.offre ?? ""} aria-label="Prix vérifié" className={select}>
            <option value="">Prix : tous</option><option value="1">Avec un prix vérifié</option><option value="neuf">Prix neuf vérifié</option><option value="reconditionne">Prix reconditionné vérifié</option>
          </select>
          <select name="annee" defaultValue={sp.annee ?? ""} aria-label="Année de sortie" className={select}>
            <option value="">Année</option>{years.map((y) => <option key={y}>{y}</option>)}
          </select>
          <label className="flex items-center gap-1.5 shrink-0 text-sm"><span className="text-muted">Max</span>
            <input name="max" type="number" min={0} step={10} defaultValue={sp.max} placeholder="€" aria-label="Prix maximum en euros" className={`${select} w-20`} />
          </label>
          <select name="tri" defaultValue={sp.tri ?? ""} aria-label="Tri" className={select}>
            <option value="">Tri : par gamme</option><option value="recent">Plus récents</option><option value="prix">Prix croissant</option><option value="nom">Nom</option>
          </select>
          {active > 0 && <Link href={href({ os: undefined, forme: undefined, segment: undefined, reseau: undefined, annee: undefined, offre: undefined, max: undefined, tri: undefined })} className="shrink-0 text-sm underline text-muted px-1">Effacer ({active})</Link>}
        </div>
      </form>

      {/* Marques sur mobile et tablette : rangée défilante. */}
      <nav aria-label="Marques" className="lg:hidden mt-3 -mx-4 px-4 flex gap-2 overflow-x-auto no-scrollbar">
        <Link scroll={false} href={href({ marque: undefined, gamme: undefined })} className={chip(!sp.marque)}>Toutes</Link>
        {navBrands.map((b) => (
          <Link scroll={false} key={b.id} href={href({ marque: b.id, gamme: undefined })} aria-current={sp.marque === b.id ? "true" : undefined} className={chip(sp.marque === b.id)}>
            {b.name} <span className="text-muted font-normal">{brandCount.get(b.id) ?? 0}</span>
          </Link>
        ))}
      </nav>
      {brandFamilies.length > 1 && (
        <nav aria-label="Gammes" className="mt-2 lg:mt-3 -mx-4 px-4 lg:mx-0 lg:px-0 flex gap-2 overflow-x-auto no-scrollbar lg:flex-wrap lg:overflow-visible">
          <Link scroll={false} href={href({ gamme: undefined })} className={chip(!sp.gamme, true)}>Toutes les gammes</Link>
          {brandFamilies.map((f) => (
            <Link scroll={false} key={f.id} href={href({ gamme: sp.gamme === f.id ? undefined : f.id })} aria-current={sp.gamme === f.id ? "true" : undefined} className={chip(sp.gamme === f.id, true)}>
              {f.label} <span className="text-muted font-normal">{familyCount.get(f.id)}</span>
            </Link>
          ))}
        </nav>
      )}

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[236px_minmax(0,1fr)] gap-6 items-start">
        {/* Menu sur ordinateur : marques puis gammes de la marque choisie, fixe pendant le défilement. */}
        <aside className="hidden lg:flex flex-col gap-3 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto no-scrollbar text-sm">
          <nav aria-label="Marques" className="bg-panel/70 border border-line rounded-2xl p-2">
            <h2 className="px-2.5 pt-1.5 pb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Marques</h2>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
              <li><Link scroll={false} href={href({ marque: undefined, gamme: undefined })} aria-current={!sp.marque ? "true" : undefined} className={side(!sp.marque)}>
                <Mono label="★" on={!sp.marque} /><span className="flex-1 min-w-0 truncate">Toutes</span><Count n={filteredTotal} on={!sp.marque} /><Chevron />
              </Link></li>
              {navBrands.map((b) => {
                const on = sp.marque === b.id;
                const sub = !!parentOf(b.id);
                return (
                  <li key={b.id} className={sub ? "pl-5 relative before:absolute before:left-[1.35rem] before:top-0 before:bottom-0 before:w-px before:bg-line" : ""}>
                    {on && brandFamilies.length > 1 ? (
                      // Marque active avec plusieurs gammes : un clic replie ou déplie ses gammes, sans changer le filtre (une seule gamme : pas de sous-menu).
                      <details open className="group/fam">
                        <summary aria-current="true" className={`${side(on, sub)} list-none cursor-pointer select-none [&::-webkit-details-marker]:hidden`}>
                          {!sub && <Mono label={b.name[0]} on={on} />}<span className="flex-1 min-w-0 truncate">{b.name}</span><Count n={brandCount.get(b.id) ?? 0} on={on} />
                          <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden className="shrink-0 text-muted transition-transform group-open/fam:rotate-90"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </summary>
                      <ul aria-label={`Gammes ${b.name}`} className="mt-1 mb-1.5 ml-[1.35rem] pl-2 border-l border-line grid grid-cols-[minmax(0,1fr)] gap-0.5">
                        <li><Link scroll={false} href={href({ gamme: undefined })} aria-current={!sp.gamme ? "true" : undefined} className={fam(!sp.gamme)}>
                          <span className="flex-1 min-w-0 truncate">Toutes les gammes</span><span className="tabular-nums text-[11px]">{brandTotal}</span>
                        </Link></li>
                        {brandFamilies.map((f) => (
                          <li key={f.id}><Link scroll={false} href={href({ gamme: sp.gamme === f.id ? undefined : f.id })} aria-current={sp.gamme === f.id ? "true" : undefined} title={f.label} className={fam(sp.gamme === f.id)}>
                            <span className="flex-1 min-w-0 truncate">{shortFamily(f.label, b.name)}</span><span className="tabular-nums text-[11px]">{familyCount.get(f.id) ?? 0}</span>
                          </Link></li>
                        ))}
                      </ul>
                      </details>
                    ) : (
                      <Link scroll={false} href={href({ marque: b.id, gamme: undefined })} aria-current={on ? "true" : undefined} className={side(on, sub)}>
                        {!sub && <Mono label={b.name[0]} on={on} />}<span className="flex-1 min-w-0 truncate">{b.name}</span><Count n={brandCount.get(b.id) ?? 0} on={on} /><Chevron />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        <section id="resultats" aria-label="Résultats" className="lg:min-h-[calc(100vh-6rem)]">
          <ScrollToResults selection={`${sp.marque ?? ""}|${sp.gamme ?? ""}`} />
          {(() => {
            // Une section repliable par gamme (et par marque si aucune marque n'est choisie) ; générations dans l'ordre, en grille continue.
            type Group = { key: string; brand: string; family: string; famId: string | null; count: number; gens: { label: string | null; items: ModelSummary[] }[] };
            const groups: Group[] = [];
            for (const m of shown) {
              const p = byRange ? placeModel(m) : { family: null, genLabel: null };
              const famLabel = byRange ? p.family?.label ?? `Autres modèles ${m.brand_name}` : "";
              const k = byRange ? `${m.brand_id}|${famLabel}` : "tout";
              let g = groups[groups.length - 1];
              if (!g || g.key !== k) { g = { key: k, brand: m.brand_name, family: famLabel, famId: p.family?.id ?? null, count: 0, gens: [] }; groups.push(g); }
              g.count++;
              let gen = g.gens[g.gens.length - 1];
              if (!gen || gen.label !== p.genLabel) { gen = { label: p.genLabel, items: [] }; g.gens.push(gen); }
              gen.items.push(m);
            }
            // Premières cartes visibles : photos chargées tout de suite et en priorité (pas de chargement différé).
            const first = new Set(shown.slice(0, 6).map((m) => m.id));
            if (!groups.length) return <p className="text-muted py-10 text-center">Aucun modèle ne correspond à ces critères.</p>;
            const grid = (items: ModelSummary[], inRange = false) => (
              <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {items.map((m) => <Card key={m.id} m={m} inRange={inRange} eager={first.has(m.id)} />)}
              </ul>
            );
            if (!byRange) return grid(groups.flatMap((g) => g.gens.flatMap((x) => x.items)));
            return groups.map((g, gi) => (
              <details key={g.key} open className="group/sec mb-3 border border-line rounded-2xl bg-panel/40 open:bg-transparent" id={g.famId ? `gamme-${g.famId}` : undefined}>
                <summary className="list-none cursor-pointer select-none flex items-center justify-between gap-3 px-3 py-2.5 min-h-[44px] [&::-webkit-details-marker]:hidden">
                  <h2 id={`g-${gi}`} className="font-extrabold text-base sm:text-lg tracking-tight">
                    {(!sp.marque || g.brand !== brand?.name) && !startsWithBrand(g.family, g.brand) ? <span className="text-muted font-semibold">{g.brand} · </span> : null}{g.family}
                  </h2>
                  <span className="flex items-center gap-2 text-xs text-muted">
                    {g.count} modèle{g.count > 1 ? "s" : ""}
                    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden className="transition-transform group-open/sec:rotate-180"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                </summary>
                {/* Grille continue : les générations se suivent dans l'ordre (récente d'abord) sans retour à la ligne forcé. */}
                <div className="px-2 pb-2">{grid(g.gens.flatMap((x) => x.items), true)}</div>
              </details>
            ));
          })()}
          {pages > 1 && (
            <nav aria-label="Pagination" className="flex flex-wrap gap-2 mt-4">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={href({ page: String(n) })} aria-current={n === page ? "page" : undefined} className={`min-w-[44px] min-h-[44px] grid place-items-center rounded-lg border ${n === page ? "border-red text-red font-bold" : "border-line"}`}>{n}</Link>
              ))}
            </nav>
          )}
        </section>
      </div>
      <CompareTray />
    </div>
  );
}

const chip = (on: boolean, small = false) =>
  `shrink-0 inline-flex items-center gap-1.5 px-3 ${small ? "py-1.5 min-h-[36px] text-xs" : "py-2 min-h-[40px] text-sm"} rounded-full border font-semibold whitespace-nowrap ${on ? "border-red bg-red-soft" : "border-line hover:border-text/40"}`;
const side = (on: boolean, small = false) =>
  `group/it relative flex items-center gap-2.5 px-2.5 ${small ? "py-1.5 min-h-[34px]" : "py-1.5 min-h-[36px]"} rounded-xl transition-colors ${on ? "bg-page font-bold shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-line before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-red" : "text-text/85 hover:bg-page/70 hover:text-text"}`;
const fam = (on: boolean) => `flex items-center gap-2 px-2.5 py-1 min-h-[30px] rounded-lg text-[13px] ${on ? "text-red font-bold bg-red-soft" : "text-muted hover:text-text hover:bg-page/70"}`;
function Mono({ label, on }: { label: string; on: boolean }) {
  return <span aria-hidden className={`shrink-0 grid place-items-center size-6 rounded-lg text-[11px] font-extrabold ${on ? "bg-red text-white" : "bg-page border border-line text-muted group-hover/it:text-text"}`}>{label}</span>;
}
function Count({ n, on }: { n: number; on: boolean }) {
  return <span className={`shrink-0 min-w-[1.75rem] text-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${on ? "bg-red-soft text-red" : "bg-page/80 text-muted"}`}>{n}</span>;
}
function Chevron() {
  return <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden className="shrink-0 text-muted opacity-0 -translate-x-1 transition-all group-hover/it:opacity-100 group-hover/it:translate-x-0 group-aria-[current=true]/it:opacity-100 group-aria-[current=true]/it:translate-x-0"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Carte compacte : vignette, identité, prix par état (jamais un budget sans prix), deux faits clés. */
/** « POCO » + « POCO F » : la gamme contient déjà le nom de la marque, inutile de le répéter. */
const startsWithBrand = (family: string, brandName: string) => family.toLocaleLowerCase("fr").startsWith(brandName.toLocaleLowerCase("fr"));
/** Sous la marque dans le menu : « HONOR Magic V (pliables) » → « Magic V (pliables) ». */
const shortFamily = (family: string, brandName: string) => {
  let rest = startsWithBrand(family, brandName) ? family.slice(brandName.length).trim() : family;
  if (/^\(.*\)$/.test(rest)) rest = rest.slice(1, -1);
  return rest ? rest.charAt(0).toLocaleUpperCase("fr") + rest.slice(1) : family;
};
const SUB = "text-xs text-text/70";

function Card({ m, inRange = false, eager = false }: { m: ModelSummary; inRange?: boolean; eager?: boolean }) {
  const fam = placeModel(m).family;
  const seg = segmentOf(m.specs);
  const prices = [
    m.minNew !== null ? { l: "Neuf", p: m.minNew, k: m.newKind, cls: "border-text/25" } : null,
    m.minRefurb !== null ? { l: "Reconditionné", p: m.minRefurb, k: m.refurbKind, cls: "border-ok/50" } : null,
  ].filter(Boolean) as { l: string; p: number; k: string | null; cls: string }[];
  const score = typeof m.specs.chip_score === "number" ? m.specs.chip_score : null;
  const visual = cardVisual(m.thumb, m.form_factor, m.brand_id, m.id);
  return (
    <li data-brand={m.brand_id} className="card-link group relative bg-panel border border-line rounded-2xl p-3 flex gap-3 hover:border-text/30 transition-colors">
      <div className="absolute top-3 right-3 z-10"><CompareToggle round id={m.id} name={m.name} visual={visual} /></div>
      <div className="absolute bottom-2 right-2 z-10"><Favorite compact id={m.id} name={m.name}/></div>
        <div className="relative shrink-0 w-[92px] self-center">
        <div data-fly className={`w-[92px] h-[124px] ${visual.type === "photo" ? "rounded-xl overflow-hidden" : ""}`}>
          <PhoneVisual visual={visual} alt={m.name} className="w-full h-full" caption={false} stage bare eager={eager} />
        </div>
        {score !== null && <ScoreRing value={score} />}
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1 pb-8">
        {/* Dans une section de gamme, marque et gamme sont déjà dans l'en-tête : pas de surtitre. */}
        {!inRange && (
          <p className="text-[11px] text-text/65 uppercase tracking-wider font-semibold truncate pr-10">
            {fam ? (startsWithBrand(fam.label, m.brand_name) ? fam.label : `${m.brand_name} · ${fam.label}`) : m.brand_name}
          </p>
        )}
        <h4 className="font-extrabold text-[15px] leading-tight -mt-0.5 pr-9">
          <Link href={`/telephone/${m.id}`} className="after:absolute after:inset-0 group-hover:text-red focus-visible:outline-none">{m.name}</Link>
        </h4>
        <p className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 pr-10 ${SUB}`}>
          <span>{shortRelease(m.release_date)}</span>
          {seg && <span>· {SEGMENT_LABELS[seg]}</span>}
          {m.net5g === "non" && <span className="font-semibold text-text">· 4G</span>}
          {m.form_factor && m.form_factor !== "classique" && <span>· {m.form_factor === "pliable" ? "Pliable" : m.form_factor === "clapet" ? "À clapet" : "Durci"}</span>}
        </p>
        {prices.length ? (
          <ul className="flex flex-wrap gap-1.5 mt-0.5">
            {prices.map((b) => (
              <li key={b.l} className={`inline-flex items-baseline gap-1.5 border rounded-md px-1.5 py-0.5 ${b.cls}`} title={b.k === "total" ? "frais inclus" : b.k === "depart" ? "prix de départ" : "hors frais, livraison à vérifier"}>
                <span className="text-[11px] uppercase tracking-wide text-text/65 font-semibold">{b.l}</span>
                <span className="text-sm font-extrabold tabular-nums text-[#4f8cff]">{euros(b.p)}</span>
                {b.k !== "total" && <span className="text-[11px] text-warn font-semibold">{b.k === "depart" ? "dès" : "hors frais"}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${SUB} mt-0.5`}>{m.priceNote?.kind === "rupture" ? `En rupture chez ${m.priceNote.seller}` : m.priceNote ? "Prix à actualiser" : "Prix non relevé"}</p>
        )}
        <SpecGrid r={m.reliable} storages={m.storages} />
      </div>
    </li>
  );
}

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
function shortRelease(d: string | null) {
  if (!d) return "Sortie non renseignée";
  if (/^\d{4}$/.test(d)) return d;
  return `${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}


/** Pastille de score (versus) : indice de puissance PickJust du processeur, sur 100. Absente si l'indice est inconnu. */
function ScoreRing({ value }: { value: number }) {
  const r = 17, c = 2 * Math.PI * r;
  return (
    <span title={`Indice de puissance PickJust : ${value}/100`} className="absolute -top-1.5 -left-1.5 w-11 h-11 rounded-full bg-page grid place-items-center shadow-md">
      <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full -rotate-90" aria-hidden>
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--line)" strokeWidth="3.5" />
        <circle cx="20" cy="20" r={r} fill="none" stroke="#4f8cff" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} />
      </svg>
      <span className="relative text-center leading-none">
        <span className="block text-[13px] font-extrabold tabular-nums">{value}</span>
        <span className="block text-[7px] font-bold uppercase tracking-wide text-muted mt-px">Puiss.</span>
      </span>
      <span className="sr-only">Indice de puissance {value} sur 100</span>
    </span>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  screen: <path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" />,
  ram: <><rect x="2" y="5" width="12" height="6" rx="1" /><path d="M5 11v2M8 11v2M11 11v2M5 5V3M8 5V3M11 5V3" /></>,
  hz: <path d="M1.5 8h2l1.5-4 2 8 2-6 1.5 2h4" />,
  battery: <><rect x="1.5" y="4.5" width="11" height="7" rx="1.5" /><path d="M14.5 7v2" /></>,
  storage: <><ellipse cx="8" cy="4" rx="5.5" ry="2" /><path d="M2.5 4v8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V4" /></>,
};

/** Caractéristiques clés en grille avec icônes, uniquement si elles viennent d'une source officielle. */
function SpecGrid({ r, storages }: { r: Record<string, unknown>; storages: number[] }) {
  const n = (k: string) => (typeof r[k] === "number" ? (r[k] as number) : null);
  const st = storages.filter((g) => g > 0);
  const items: [string, string][] = [];
  if (n("screen_in") !== null) items.push(["screen", `${String(n("screen_in")).replace(".", ",")}″`]);
  if (n("ram_gb") !== null) items.push(["ram", `${n("ram_gb")} Go RAM`]);
  if (n("refresh_hz") !== null) items.push(["hz", `${n("refresh_hz")} Hz`]);
  if (n("battery_mah") !== null) items.push(["battery", `${n("battery_mah")!.toLocaleString("fr-FR")} mAh`]);
  if (items.length < 4 && st.length) items.push(["storage", st.map((g) => (g >= 1024 ? `${g / 1024} To` : `${g} Go`)).join(" / ")]);
  if (!items.length) return null;
  return (
    <ul className="mt-auto pt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
      {items.slice(0, 4).map(([k, v]) => (
        <li key={k} className="flex items-center gap-1.5 text-xs text-text/75 min-w-0">
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted" aria-hidden>{ICONS[k]}</svg>
          <span className="truncate tabular-nums">{v}</span>
        </li>
      ))}
    </ul>
  );
}
