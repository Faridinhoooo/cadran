import type { Metadata } from "next";
import Link from "next/link";
import { BudgetForm } from "@/components/BudgetForm";
import { FrenchFlag } from "@/components/Logo";
import { PhoneIllustration, PhotoFrame } from "@/components/ui";
import { brands, catalogSummaries, lastUpdate, type ModelSummary } from "@/lib/queries";
import { dateTimeFr, euros } from "@/lib/format";
import { cardVisual } from "@/lib/visual";

// Proposition de refonte de l'accueil (aperçu local, non référencé). Mêmes données et mêmes liens que l'accueil
// actuel : seule la présentation change.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Aperçu — nouvel accueil", robots: { index: false, follow: false } };

const QUICK = [200, 300, 400, 600, 800];
// Trois catégories calculées à partir des prix réellement relevés (aucun prix ni modèle ajouté). Les guides par budget
// gardent leurs pages dédiées ; les catégories renvoient vers le guide ou le catalogue filtré correspondant.
const RANGES = [
  { key: "essentiel", label: "L'essentiel", hint: "Jusqu'à 400 €", min: 0, max: 400, href: "/meilleurs-smartphones/400" },
  { key: "equilibre", label: "L'équilibre", hint: "De 400 à 800 €", min: 400, max: 800, href: "/catalogue?max=800&tri=prix" },
  { key: "premium", label: "Le premium", hint: "Au-dessus de 800 €", min: 800, max: Infinity, href: "/catalogue?tri=recent" },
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
// Mode clair à la première visite ; un choix enregistré par le bouton de thème est toujours respecté.
const LIGHT_BY_DEFAULT = `try{if(!localStorage.getItem("pickjust-theme"))document.documentElement.dataset.theme="light"}catch(e){}`;
const lowest = (m: ModelSummary) => Math.min(m.minNew ?? Infinity, m.minRefurb ?? Infinity);
const hasPhoto = (m: ModelSummary) => cardVisual(m.thumb, m.form_factor).type === "photo";

/** Jusqu'à n modèles de marques différentes (photo autorisée d'abord), puis complète si besoin. */
function diverse(list: ModelSummary[], n: number) {
  const sorted = [...list].sort((a, b) => Number(hasPhoto(b)) - Number(hasPhoto(a)));
  const out: ModelSummary[] = [];
  for (const m of sorted) if (out.length < n && !out.some((o) => o.brand_id === m.brand_id)) out.push(m);
  for (const m of sorted) if (out.length < n && !out.includes(m)) out.push(m);
  return out;
}

export default function HomePreview() {
  const updated = lastUpdate();
  const all = catalogSummaries();
  const priced = all.filter((m) => Number.isFinite(lowest(m)));
  const allBrands = brands();

  // Héros : un modèle par gamme, de marques différentes si possible, avec une photographie autorisée.
  const withPhoto = priced.filter(hasPhoto);
  const hero: ModelSummary[] = [];
  for (const r of [RANGES[1], RANGES[2], RANGES[0]]) {
    const inRange = withPhoto.filter((x) => lowest(x) > r.min && lowest(x) <= r.max && !hero.includes(x));
    const m = inRange.find((x) => !hero.some((h) => h.brand_id === x.brand_id)) ?? inRange[0];
    if (m) hero.push(m);
  }
  const ranges = RANGES.map((r) => {
    const band = priced.filter((m) => lowest(m) > r.min && lowest(m) <= r.max);
    // Photos autorisées uniquement ; les autres marques de la gamme sont citées en texte.
    const picks = diverse(band.filter(hasPhoto), 3);
    const others = [...new Set(band.filter((m) => !picks.includes(m)).map((m) => allBrands.find((b) => b.id === m.brand_id)?.name ?? m.brand_id))];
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
    [String(brandTiles.length), "marques comparées"],
    ["0 €", "payé par un vendeur pour être classé"],
  ];

  return (
    <div className="premium overflow-x-clip">
      <script dangerouslySetInnerHTML={{ __html: LIGHT_BY_DEFAULT }} />
      <div className="pj-tricolore" aria-hidden />
      <p className="border-b border-line text-center text-xs text-muted py-2 px-4">
        Proposition de refonte, visible seulement en local · <Link href="/" className="underline underline-offset-2 hover:text-text">voir l&apos;accueil actuel</Link>
      </p>

      {/* ——— Héros ——— */}
      <section className="relative">
        <div className="pj-glow absolute left-1/2 -translate-x-1/2 -top-48 w-[56rem] h-[40rem] pointer-events-none" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8 pt-12 sm:pt-20 pb-12 sm:pb-16 text-center">
          <p className="rise inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-xs sm:text-sm text-muted">
            <FrenchFlag height={11} /> Comparateur indépendant · prix du marché français
          </p>
          <h1 className="rise display text-[2.9rem] leading-[0.95] sm:text-7xl xl:text-[6.5rem] mt-6">
            Le bon smartphone.
            <br />
            <span className="pj-fade-text">Au juste prix.</span>
          </h1>
          <p className="rise rise-2 text-lg sm:text-xl text-muted mt-6 max-w-2xl mx-auto leading-relaxed">
            Ton budget, tes besoins, jusqu&apos;à trois recommandations. Des prix relevés chez les vendeurs, datés, et la raison de chaque choix.
          </p>
          <div className="rise rise-2 mt-8 max-w-xl mx-auto text-left">
            <BudgetForm />
          </div>
          <div className="rise rise-3 mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="Budgets fréquents">
            {QUICK.map((b) => (
              <Link key={b} href={`/trouver?budget=${b}`} className="chip">{euros(b)}</Link>
            ))}
          </div>

          <div className="rise rise-3 mt-12 sm:mt-16 grid grid-cols-3 items-end gap-3 sm:gap-6 max-w-3xl mx-auto">
            {hero.length ? hero.map((m, i) => (
              <Link key={m.id} href={`/telephone/${m.id}`} className={`group block ${i === 1 ? "" : "sm:scale-90 origin-bottom"}`}>
                <PhotoFrame media={m.thumb} alt={m.name} form={m.form_factor} className="pj-stage aspect-[4/5] rounded-[24px] transition-transform duration-500 group-hover:-translate-y-1.5" />
                <p className="mt-3 text-xs sm:text-sm font-medium truncate">{m.name}</p>
                <p className="text-xs text-muted tabular-nums">dès {euros(lowest(m))}</p>
              </Link>
            )) : <PhoneIllustration className="col-span-3 w-48 mx-auto float" />}
          </div>
        </div>
      </section>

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
            <li key={r.key}>
              <Link href={r.href} className="pj-card group flex flex-col h-full overflow-hidden p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="display text-3xl">{r.label}</p>
                  <p className="text-sm text-muted tabular-nums shrink-0">{r.count} modèle{r.count > 1 ? "s" : ""}</p>
                </div>
                <p className="text-sm text-muted mt-1">{r.hint}</p>
                <div className="grid grid-cols-3 gap-2 mt-6">
                  {r.picks.length ? r.picks.map((m) => (
                    <div key={m.id}>
                      <PhotoFrame media={m.thumb} alt={m.name} form={m.form_factor} className="pj-stage aspect-[4/5] rounded-2xl" />
                      <p className="mt-2 text-xs text-muted truncate">{m.name}</p>
                    </div>
                  )) : <p className="col-span-3 py-8 text-center text-sm text-muted">{r.count ? "Photos officielles à venir pour cette gamme." : "Aucun prix vérifié dans cette gamme pour l’instant."}</p>}
                </div>
                {r.others.length > 0 && <p className="mt-4 text-xs text-muted">Aussi : {r.others.join(", ")}</p>}
                <p className="pt-6 mt-auto text-sm font-medium flex items-center gap-2">
                  {r.key === "essentiel" ? "Voir le guide" : "Voir les modèles"} <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ——— Méthode ——— */}
      <section aria-labelledby="comment" className="mx-auto max-w-6xl px-5 sm:px-8 pt-16 sm:pt-24">
        <div className="pj-card pj-dots !transform-none px-6 sm:px-12 py-12 sm:py-16">
          <p className="eyebrow">Méthode</p>
          <h2 id="comment" className="display text-5xl sm:text-7xl mt-2">3 choix. <span className="pj-fade-text">Pas 300.</span></h2>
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
        <ul className="flex flex-wrap gap-2.5 mt-8">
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
