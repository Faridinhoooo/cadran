import { segmentOf } from "@/lib/chips";
import { catalogPrice, inPriceBand } from "@/lib/catalog-price";
import {Drops} from "@/components/Market";
import Link from "next/link";
import { BudgetForm } from "@/components/BudgetForm";
import { VoiceSearch } from "@/components/VoiceSearch";
import { FrenchFlag } from "@/components/Logo";
import { PhotoFrame } from "@/components/ui";
import { brandAliases, brands, catalogSummaries, lastUpdate, type ModelSummary } from "@/lib/queries";
import { dateTimeFr, euros } from "@/lib/format";
import { cardVisual } from "@/lib/visual";

// Accueil PICKJUST. Toutes les valeurs viennent du catalogue publié et des offres réellement relevées.
export const dynamic = "force-dynamic";

const QUICK = [200, 300, 400, 600, 800];
// Trois catégories calculées à partir des prix réellement relevés (aucun prix ni modèle ajouté). Les guides par budget
// gardent leurs pages dédiées ; chaque catégorie renvoie au catalogue filtré avec exactement les mêmes bornes.
const RANGES = [
  { key: "essentiel", label: "L'essentiel", hint: "Jusqu'à 400 €", min: 0, max: 400, href: "/catalogue?max=400&tri=prix" },
  { key: "equilibre", label: "L'équilibre", hint: "Plus de 400 € et jusqu’à 800 €", min: 400, max: 800, href: "/catalogue?min=400&max=800&tri=prix" },
  { key: "premium", label: "Le premium", hint: "Au-dessus de 800 €", min: 800, max: Infinity, href: "/catalogue?min=800&tri=prix" },
];
const ICON = {
  prix: <><path d="M18 6.3A7 7 0 1 0 18 17.7" /><path d="M4 10.5h9M4 13.5h9" /></>,
  source: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 14l2 2 4-4" /></>,
  classement: <><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  budget: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 15h2" /></>,
  besoins: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  selection: <><path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8-4.3-4.1 5.9-.9z" /></>,
};
function Pictogram({ name }: { name: keyof typeof ICON }) {
  return (
    <span aria-hidden className="pj-icon">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{ICON[name]}</svg>
    </span>
  );
}
const lowest = (m: ModelSummary) => catalogPrice(m);
const hasPhoto = (m: ModelSummary) => cardVisual(m.thumb, m.form_factor).type === "photo";

export default function Home() {
  const updated = lastUpdate();
  const all = catalogSummaries();
  const priced = all.filter((m) => Number.isFinite(lowest(m)));
  const allBrands = brands();

  const appearances = new Map<string, number>();
  const ranges = RANGES.map((r) => {
    const band = priced.filter((m) => inPriceBand(lowest(m), r.min, r.max));
    const segment = r.key === "essentiel" ? "entree" : r.key === "equilibre" ? "milieu" : "haut";
    const backups = all.filter(m => !Number.isFinite(lowest(m)) && !m.priceNote && segmentOf(m.specs) === segment);
    const picks: ModelSummary[] = [];
    const countFor = (m: ModelSummary) => appearances.get(m.brand_id) ?? 0;
    for (const pool of [band, backups]) {
      const sorted = [...pool].sort((a,b) => countFor(a)-countFor(b) || Number(hasPhoto(b))-Number(hasPhoto(a)) ||
        (b.release_date ?? "").localeCompare(a.release_date ?? "") || a.id.localeCompare(b.id));
      for (const m of sorted) {
        if (picks.length === 2) break;
        if (countFor(m) >= 2 || picks.some(x => x.brand_id === m.brand_id)) continue;
        picks.push(m);
        appearances.set(m.brand_id,countFor(m)+1);
      }
    }
    const others = [...new Set(band.filter((m) => !picks.some(p => p.brand_id === m.brand_id)).map((m) => allBrands.find((b) => b.id === m.brand_id)?.name ?? m.brand_id))];
    return { ...r, count: band.length, picks, others };
  });

  const count = new Map<string, number>();
  for (const m of all) count.set(m.brand_id, (count.get(m.brand_id) ?? 0) + 1);
  const brandTiles = allBrands
    .map((b) => ({ ...b, n: count.get(b.id) ?? 0, from: Math.min(...all.filter((m) => m.brand_id === b.id).map(lowest)) }))
    .filter((b) => b.n > 0)
    .sort((a, b) => b.n - a.n);

  // Chiffres calculés sur le même périmètre que les fiches affichées.
  const stats: [string, string][] = [
    [String(all.length), "smartphones référencés"],
    [String(priced.length), "avec un prix vérifié récent"],
    // Marques au sens du catalogue : REDMI et POCO comptent avec Xiaomi, comme dans le menu des marques.
    [String(new Set(brandTiles.map((b) => b.parent_id ?? b.id)).size), "marques comparées"],
    ["0 €", "payé par un vendeur pour être classé"],
  ];

  return (
    <div className="overflow-x-clip">
      <aside aria-label="Offre partenaire Simbye" className="flex justify-center px-4 pt-4 sm:pt-5">
        <Link href="/esim#conditions-simbye" className="simbye-promo">
          <strong className="simbye-promo-discount">−15 %</strong>
          <span>
            <span className="simbye-promo-label">Offre partenaire · Simbye</span>
            <span className="block font-semibold">eSIM de voyage · Code <strong>PICKJUST</strong></span>
          </span>
          <span aria-hidden="true" className="simbye-promo-arrow">→</span>
        </Link>
      </aside>
      <section className="studio">
        <div className="stage">
          <p className="eyebrow">Comparateur indépendant</p>
          <div className="devices" aria-hidden="true"><div/><div/></div>
          <h1 className="display">
            Le bon smartphone,
            <br />
            <span className="pj-fade-text">au juste prix.</span>
          </h1>
          <p className="rise rise-2 text-lg sm:text-xl text-muted mt-6 max-w-2xl mx-auto leading-relaxed">
            Indique ton budget et tes priorités. On te propose jusqu’à 3 smartphones avec des prix vérifiés en France.
          </p>
          <p className="relative z-10 mt-3 text-sm font-semibold">
            <Link href="/classement" className="underline decoration-line underline-offset-4 hover:decoration-current">
              Aucun vendeur ne paie pour passer devant
            </Link>
          </p>
          <div className="rise rise-2 mt-8 max-w-xl mx-auto text-left">
            <BudgetForm defaultValue={400} />
          </div>

          <div className="rise rise-3 mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="Budgets fréquents">
            {QUICK.map((b) => (
              <Link key={b} href={`/trouver?budget=${b}`} className="preset">{euros(b)}</Link>
            ))}
          </div>
          <div className="rise rise-2 mt-4 max-w-xl mx-auto">
            <VoiceSearch brands={brandAliases()} />
          </div>

          {/* Réassurance : PICKJUST compare, il ne vend pas. */}
          <ul className="rise rise-3 mt-10 sm:mt-14 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-0 sm:divide-x sm:divide-line text-sm sm:text-base font-semibold">
            {[
              { t: "Gratuit", d: <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8ZM7.5 7.5h.01" /> },
              { t: "Classement indépendant", d: <><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></> },
              { t: "Sans inscription", d: <><path d="M3 4h2l2.4 11h10.2L20 8H7" /><circle cx="9" cy="19" r="1.4" /><circle cx="17" cy="19" r="1.4" /><path d="M3 3l18 18" /></> },
            ].map((x) => (
              <li key={x.t} className="flex items-center gap-2.5 sm:px-6">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-red shrink-0">{x.d}</svg>
                {x.t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="home-upgrade mx-auto max-w-6xl"><div><h2 className="display">Tu hésites à changer ?</h2><p>Compare ton téléphone actuel avec celui qui te fait envie.</p></div><Link href="/comparer" className="btn btn-ghost">Comparer deux modèles →</Link></div>
      <Drops models={all}/>
      {/* ——— Chiffres (même périmètre que les fiches affichées) ——— */}
      <section aria-label="Le catalogue en chiffres" className="border-y border-line">
        <dl className="mx-auto max-w-6xl grid grid-cols-2 lg:grid-cols-4">
          {stats.map(([v, l], i) => (
            <div key={l} className={`flex flex-col-reverse px-5 sm:px-8 py-7 sm:py-10 border-line ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
              <dt className="text-sm text-muted mt-1.5">{l}</dt>
              <dd className="display text-4xl sm:text-5xl tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {updated && (
          <p className="border-t border-line py-3 text-xs sm:text-sm text-muted flex flex-wrap items-center justify-center gap-2 text-center px-4">
            <span className="live" aria-hidden /> Prix actualisés le {dateTimeFr(updated)} ·{" "}
            <Link href="/couverture" className="underline underline-offset-2 hover:text-text">sources et lacunes</Link>
          </p>
        )}
      </section>

      {/* ——— Engagements (règles réellement appliquées) ——— */}
      <section aria-label="Nos engagements" className="mx-auto max-w-6xl px-5 sm:px-8 pt-12 sm:pt-16">
        <ul className="grid gap-6 md:grid-cols-3">
          {([
            ["prix", "Prix vérifiés et datés", "Relevés chez les vendeurs, livraison comprise quand elle est publiée.", "/couverture"],
            ["source", "Chaque donnée sourcée", "Fiche constructeur, étiquette énergie européenne : la source est indiquée.", "/couverture"],
            ["classement", "Classement indépendant", "Aucun vendeur ne paie pour être mieux placé. La méthode est publique.", "/classement"],
          ] as const).map(([icon, title, text, href]) => (
            <li key={title}>
              <Link href={href} className="group flex gap-4 items-start">
                <Pictogram name={icon} />
                <span>
                  <span className="block font-semibold text-sm group-hover:underline underline-offset-4">{title}</span>
                  <span className="block text-sm text-muted mt-0.5 leading-snug">{text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ——— Trois catégories ——— */}
      <section aria-labelledby="gammes" className="mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Catégories</p>
            <h2 id="gammes" className="display text-4xl sm:text-6xl mt-2">Choisis ta gamme.</h2>
          </div>
          <Link href="/meilleurs-smartphones" className="link-arrow">Tous les guides par budget</Link>
        </div>
        <ul className="grid md:grid-cols-3 gap-4 mt-8">
          {ranges.map((r) => (
            <li key={r.key} data-range={r.key}>
              <div className="pj-card group flex flex-col h-full overflow-hidden p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="display text-3xl">{r.label}</p>
                  <p className="text-sm text-muted tabular-nums shrink-0">{r.count ? r.count+" avec prix" : "Sélection"}</p>
                </div>
                <p className="text-sm text-muted mt-1">{r.hint}</p>
                <div className="range-pics grid grid-cols-3 gap-2 mt-6">
                  {r.picks.length ? r.picks.map((m) => (
                    <div key={m.id} className="relative"><Link href={"/telephone/"+m.id} className="block text-center hover:underline">
                      <PhotoFrame media={m.thumb} alt={m.name} brandId={m.brand_id} seed={m.id} form={m.form_factor} className="pj-stage aspect-[100/136] rounded-2xl" />
                      <p className="mt-2 text-xs text-muted text-center leading-snug break-words">{m.name}</p><span className="text-xs font-semibold">{Number.isFinite(lowest(m)) ? "Dès "+euros(lowest(m)) : "Prix à vérifier"}</span></Link>
                    </div>
                  )) : <p className="col-span-3 py-8 text-center text-sm text-muted">Aucun prix vérifié dans cette gamme pour l’instant.</p>}
                </div>
                {r.others.length > 0 && <p className="mt-4 text-xs text-muted">Autres marques · {r.others.join(", ")}</p>}
                {r.picks.some(m=>!Number.isFinite(lowest(m))) && <p className="mt-3 text-xs text-muted">Sans tarif, la gamme est estimée selon la puce. Le budget reste à vérifier.</p>}
                <Link href={r.count ? r.href : "/catalogue"} className="pt-6 mt-auto text-sm font-medium flex items-center gap-2">
                  {r.count ? "Voir les modèles avec prix" : "Explorer le catalogue"} <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ——— Méthode ——— */}
      <section aria-labelledby="comment" className="mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-24">
        <div className="pj-card pj-dots !transform-none px-6 sm:px-12 py-12 sm:py-16 [container-type:inline-size]">
          <p className="eyebrow">Méthode</p>
          <h2 id="comment" className="display text-[min(12cqi,4.5rem)] mt-2">3 choix. <span className="pj-fade-text">Pas 300.</span></h2>
          <ol className="grid md:grid-cols-3 gap-8 mt-10">
            {([
              ["budget", "Ton budget", "Le montant maximum, livraison et frais obligatoires compris."],
              ["besoins", "Tes besoins", "L'état, ta priorité, iPhone ou Android, puis quelques précisions si tu le souhaites."],
              ["selection", "Notre sélection", "Jusqu'à trois recommandations, chacune expliquée, parmi les offres vérifiées."],
            ] as const).map(([icon, t, d]) => (
              <li key={t} className="border-t border-line pt-5">
                <Pictogram name={icon} />
                <h3 className="display text-2xl mt-4">{t}</h3>
                <p className="text-muted mt-2 leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
          <Link href="/trouver" className="btn btn-primary mt-10">Trouver mon smartphone</Link>
        </div>
      </section>

      {/* ——— Par marque ——— */}
      <section aria-labelledby="marques" className="mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-24">
        <p className="eyebrow">Catalogue</p>
        <h2 id="marques" className="display text-4xl sm:text-6xl mt-2">Par marque.</h2>
        {/* Smartphone : grille de rangées uniformes. */}
        <ul className="grid grid-cols-2 gap-3 mt-8 sm:hidden">
          {brandTiles.map((b, i) => (
            <li key={b.id} className={`min-w-0 ${i === brandTiles.length - 1 && brandTiles.length % 2 ? "col-span-2" : ""}`}>
              <Link href={`/catalogue?marque=${b.id}`} className="pj-card !rounded-full h-full flex items-center justify-between gap-3 px-4 py-3.5">
                <span className="font-semibold truncate">{b.name}</span>
                <span className="text-sm text-muted tabular-nums shrink-0">{b.n}<span className="sr-only"> modèle{b.n > 1 ? "s" : ""}</span></span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 sm:hidden">
          <Link href="/catalogue" className="btn btn-primary w-full">Voir tout le catalogue <span aria-hidden>→</span></Link>
        </div>
        {/* Ordinateur : présentation d'origine. */}
        <ul className="hidden sm:flex flex-wrap gap-2.5 mt-8">
          {brandTiles.map((b) => (
            <li key={b.id}>
              <Link href={`/catalogue?marque=${b.id}`} className="pj-card !rounded-full inline-flex items-baseline gap-2.5 px-5 py-2.5">
                <span className="font-semibold">{b.name}</span>
                <span className="text-xs text-muted tabular-nums">{b.n}{Number.isFinite(b.from) && <> · dès {euros(b.from)}</>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ——— Appel final ——— */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-24 pb-4 text-center">
        <h2 className="display text-4xl sm:text-6xl">Une minute <span className="pj-fade-text">pour bien choisir.</span></h2>
        <p className="text-muted mt-4 text-lg max-w-xl mx-auto">Sans inscription, sans cookie publicitaire, sans vendeur qui paie pour passer devant.</p>
        <div className="flex flex-wrap justify-center gap-3 mt-8">
          <Link href="/trouver" className="btn btn-primary">Trouver mon smartphone</Link>
          <Link href="/comparer" className="btn btn-ghost">Comparer des modèles</Link>
        </div>
        <p className="mt-10 inline-flex items-center gap-2 text-xs text-muted"><FrenchFlag height={10} /> Conçu en France, pour le marché français</p>
      </section>
    </div>
  );
}
