import type { Metadata } from "next";
import Link from "next/link";
import { OFFER_MAX_AGE_DAYS } from "@/lib/engine";
import { BudgetForm } from "@/components/BudgetForm";
import { FrenchFlag } from "@/components/Logo";
import { PhoneIllustration, PhotoFrame } from "@/components/ui";
import { brands, catalogSummaries, coverage, lastUpdate, type ModelSummary } from "@/lib/queries";
import { dateTimeFr, euros } from "@/lib/format";
import { cardVisual } from "@/lib/visual";

// Proposition de refonte de l'accueil (aperçu local, non référencé). Mêmes données et mêmes liens que l'accueil
// actuel : seule la présentation change.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Aperçu — nouvel accueil", robots: { index: false, follow: false } };

const QUICK = [200, 300, 400, 600, 800];
const SHOWCASE = [300, 600, 1000, 2500];
const lowest = (m: ModelSummary) => Math.min(m.minNew ?? Infinity, m.minRefurb ?? Infinity);

export default function HomePreview() {
  const { totals } = coverage();
  const updated = lastUpdate();
  const all = catalogSummaries();
  const allBrands = brands();

  const hasPhoto = (m: ModelSummary) => cardVisual(m.thumb, m.form_factor).type === "photo";

  const showcase = SHOWCASE.map((b, i) => {
    const floor = i ? SHOWCASE[i - 1] : 0;
    const band = all.filter((m) => lowest(m) <= b && lowest(m) > floor).sort((x, y) => Number(hasPhoto(y)) - Number(hasPhoto(x)) || lowest(y) - lowest(x));
    return { budget: b, floor, count: all.filter((m) => lowest(m) <= b).length, picks: band.slice(0, 3) };
  });
  // Héros : trois modèles avec une photographie autorisée et un prix relevé, sinon l'illustration PickJust.
  const hero = all.filter((m) => hasPhoto(m) && Number.isFinite(lowest(m))).sort((a, b) => lowest(b) - lowest(a)).slice(0, 3);

  const count = new Map<string, number>();
  for (const m of all) count.set(m.brand_id, (count.get(m.brand_id) ?? 0) + 1);
  const brandTiles = allBrands
    .map((b) => ({ ...b, n: count.get(b.id) ?? 0, from: Math.min(...all.filter((m) => m.brand_id === b.id).map(lowest)) }))
    .filter((b) => b.n > 0)
    .sort((a, b) => b.n - a.n);

  return (
    <div className="premium overflow-x-clip">
      <div className="pj-tricolore" aria-hidden />
      <p className="border-b border-line bg-panel text-center text-xs text-muted py-2 px-4">
        Proposition de refonte, visible seulement en local · <Link href="/" className="underline underline-offset-2 hover:text-text">voir l&apos;accueil actuel</Link>
      </p>

      {/* ——— Héros ——— */}
      <section className="relative">
        <div className="pj-glow absolute left-1/2 -translate-x-1/2 -top-40 w-[60rem] h-[50rem] pointer-events-none" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-28 pb-20 sm:pb-28 text-center">
          <p className="rise inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-xs sm:text-sm text-muted">
            <FrenchFlag height={11} /> Comparateur indépendant · prix du marché français
          </p>
          <h1 className="rise display text-[3.1rem] leading-[0.95] sm:text-8xl xl:text-[7.5rem] mt-7">
            Le bon smartphone.
            <br />
            <span className="pj-fade-text">Au juste prix.</span>
          </h1>
          <p className="rise rise-2 text-lg sm:text-xl text-muted mt-7 max-w-2xl mx-auto leading-relaxed">
            Ton budget, trois questions, trois téléphones. Des prix relevés chez les vendeurs et la raison de chaque choix.
          </p>
          <div className="rise rise-2 mt-10 max-w-xl mx-auto text-left">
            <BudgetForm />
          </div>
          <div className="rise rise-3 mt-6 flex flex-wrap items-center justify-center gap-2" aria-label="Budgets fréquents">
            {QUICK.map((b) => (
              <Link key={b} href={`/trouver?budget=${b}`} className="chip">{euros(b)}</Link>
            ))}
          </div>

          <div className="rise rise-3 relative mt-16 sm:mt-24 flex items-end justify-center gap-3 sm:gap-6">
            {hero.length === 3 ? hero.map((m, i) => (
              <Link key={m.id} href={`/telephone/${m.id}`} className={`group block ${i === 1 ? "w-[42%] sm:w-64" : "w-[28%] sm:w-44 opacity-80"}`}>
                <PhotoFrame media={m.thumb} alt={m.name} form={m.form_factor} className="aspect-[3/4] rounded-[24px] transition-transform duration-500 group-hover:-translate-y-1.5" />
                <p className="mt-3 text-xs sm:text-sm text-muted truncate">{m.name}</p>
              </Link>
            )) : <PhoneIllustration className="w-56 float" />}
          </div>
        </div>
      </section>

      {/* ——— Chiffres ——— */}
      <section aria-label="Le catalogue en chiffres" className="border-y border-line">
        <dl className="mx-auto max-w-6xl grid grid-cols-2 lg:grid-cols-4">
          {[
            [String(totals.published), "smartphones référencés"],
            [String(totals.priced), `avec un prix de moins de ${OFFER_MAX_AGE_DAYS} jours`],
            [String(totals.recentOffers), "offres récentes relevées"],
            ["0 €", "payé par un vendeur pour être classé"],
          ].map(([v, l], i) => (
            <div key={l} className={`flex flex-col-reverse px-5 sm:px-8 py-10 sm:py-14 border-line ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
              <dt className="text-sm text-muted mt-2">{l}</dt>
              <dd className="display text-4xl sm:text-6xl tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {updated && (
          <p className="border-t border-line py-4 text-xs sm:text-sm text-muted flex flex-wrap items-center justify-center gap-2 text-center px-4">
            <span className="live" aria-hidden /> Prix actualisés le {dateTimeFr(updated)} ·{" "}
            <Link href="/couverture" className="underline underline-offset-2 hover:text-text">sources et lacunes</Link>
          </p>
        )}
      </section>

      {/* ——— Par budget ——— */}
      <section aria-labelledby="budgets" className="mx-auto max-w-6xl px-5 sm:px-8 pt-24 sm:pt-36">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow">Guides</p>
            <h2 id="budgets" className="display text-4xl sm:text-7xl mt-3">Par budget.</h2>
          </div>
          <Link href="/meilleurs-smartphones" className="link-arrow">Tous les budgets</Link>
        </div>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
          {showcase.map((s) => (
            <li key={s.budget}>
              <Link href={`/meilleurs-smartphones/${s.budget}`} className="pj-card group flex flex-col h-full overflow-hidden">
                <div className="px-6 pt-7">
                  <p className="text-xs uppercase tracking-[0.16em] text-muted">Jusqu&apos;à</p>
                  <p className="display text-4xl sm:text-5xl mt-1 tabular-nums">{euros(s.budget)}</p>
                  <p className="text-sm text-muted mt-2 tabular-nums">{s.count} modèle{s.count > 1 ? "s" : ""}</p>
                </div>
                <div className="grid grid-cols-3 gap-2 px-5 mt-7">
                  {s.picks.length ? s.picks.map((m) => (
                    <PhotoFrame key={m.id} media={m.thumb} alt={m.name} form={m.form_factor} className="aspect-[3/4] rounded-2xl" />
                  )) : <p className="col-span-3 py-10 text-center text-sm text-muted">Aucune offre relevée</p>}
                </div>
                <p className="px-6 pt-6 pb-7 mt-auto text-sm font-medium flex items-center gap-2">
                  Voir la sélection <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ——— Méthode ——— */}
      <section aria-labelledby="comment" className="mx-auto max-w-6xl px-5 sm:px-8 pt-24 sm:pt-36">
        <div className="pj-card pj-dots !transform-none px-6 sm:px-14 py-16 sm:py-24">
          <p className="eyebrow">Méthode</p>
          <h2 id="comment" className="display text-5xl sm:text-8xl mt-3">3 choix.<br /><span className="pj-fade-text">Pas 300.</span></h2>
          <ol className="grid md:grid-cols-3 gap-10 md:gap-8 mt-14">
            {[
              ["01", "Ton budget", "Livraison et frais obligatoires compris. Une offre à 395 € avec 10 € de frais dépasse un budget de 400 €."],
              ["02", "3 questions", "L'état, ta priorité, iPhone ou Android. Puis, si tu veux : écran, stockage, usage, durée de conservation."],
              ["03", "3 choix expliqués", "Processeur, mémoire, batterie, support logiciel, et pourquoi chaque téléphone te correspond."],
            ].map(([n, t, d]) => (
              <li key={n} className="border-t border-line pt-6">
                <p className="font-mono text-sm text-muted tabular-nums">{n}</p>
                <h3 className="display text-2xl sm:text-3xl mt-3">{t}</h3>
                <p className="text-muted mt-3 leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
          <Link href="/trouver" className="btn btn-primary mt-14">Trouver mon smartphone</Link>
        </div>
      </section>

      {/* ——— Par marque ——— */}
      <section aria-labelledby="marques" className="mx-auto max-w-6xl px-5 sm:px-8 pt-24 sm:pt-36">
        <p className="eyebrow">Catalogue</p>
        <h2 id="marques" className="display text-4xl sm:text-7xl mt-3">Par marque.</h2>
        <ul className="flex flex-wrap gap-2.5 sm:gap-3 mt-10">
          {brandTiles.map((b) => (
            <li key={b.id}>
              <Link href={`/catalogue?marque=${b.id}`} className="pj-card !rounded-full inline-flex items-baseline gap-2.5 px-5 py-3">
                <span className="font-semibold">{b.name}</span>
                <span className="text-xs text-muted tabular-nums">{b.n}{Number.isFinite(b.from) && <> · dès {euros(b.from)}</>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ——— Appel final ——— */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 py-24 sm:py-36 text-center">
        <h2 className="display text-5xl sm:text-8xl">Une minute<br /><span className="pj-fade-text">pour bien choisir.</span></h2>
        <p className="text-muted mt-6 text-lg max-w-xl mx-auto">Sans inscription, sans cookie publicitaire, sans vendeur qui paie pour passer devant.</p>
        <div className="flex flex-wrap justify-center gap-3 mt-10">
          <Link href="/trouver" className="btn btn-primary">Trouver mon smartphone</Link>
          <Link href="/comparer" className="btn btn-ghost">Comparer des modèles</Link>
        </div>
        <p className="mt-14 inline-flex items-center gap-2 text-xs text-muted"><FrenchFlag height={10} /> Conçu en France, pour le marché français</p>
      </section>
    </div>
  );
}
