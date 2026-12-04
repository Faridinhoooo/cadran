import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Wordmark } from "@/components/Wordmark";
import { GUIDE_BUDGETS } from "@/lib/budget-guide";
import { euros } from "@/lib/format";

/** Engagements affichés en tête du pied de page : uniquement des règles réellement appliquées par le site. */
const ICONS: Record<string, React.ReactNode> = {
  prix: <><path d="M18 6.3A7 7 0 1 0 18 17.7" /><path d="M4 10.5h9M4 13.5h9" /></>,
  source: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 14l2 2 4-4" /></>,
  classement: <><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
};

const PROMISES: [icon: string, title: string, text: string, href: string][] = [
  ["prix", "Prix relevés chaque jour", "Chez les boutiques officielles, frais de livraison compris quand ils sont publiés.", "/couverture"],
  ["source", "Chaque donnée sourcée", "Fiche constructeur, étiquette énergie européenne, tests publiés : la source est toujours indiquée.", "/couverture"],
  ["classement", "Classement indépendant", "Aucun vendeur ne peut payer pour être mieux placé. La méthode est publique.", "/classement"],
];

const COLUMNS: [title: string, links: [href: string, label: string][]][] = [
  ["Choisir", [["/trouver", "Trouver mon smartphone"], ["/catalogue", "Catalogue"], ["/comparer", "Comparer"], ["/suivis", "Mes suivis de prix"]]],
  ["Transparence", [["/a-propos", "À propos"], ["/couverture", "Sources et méthode"], ["/classement", "Comment nous classons"], ["/contact", "Contact"], ["/mentions-legales", "Mentions légales"], ["/confidentialite", "Confidentialité"]]],
];

const heading = "text-[11px] font-bold uppercase tracking-[0.12em] text-muted";
const link = "text-sm text-text/80 hover:text-red transition-colors";

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-panel border-t border-line">
      {/* Engagements */}
      <div className="border-b border-line">
        <ul className="mx-auto max-w-7xl px-4 sm:px-6 py-8 grid gap-5 md:gap-6 md:grid-cols-3">
          {PROMISES.map(([icon, title, text, href]) => (
            <li key={title}>
              <Link href={href} className="group flex gap-3.5 items-start">
                <span aria-hidden className="grid place-items-center size-10 shrink-0 rounded-2xl bg-red-soft text-red">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[icon]}</svg>
                </span>
                <span>
                  <span className="block font-semibold text-sm group-hover:text-red transition-colors">{title}</span>
                  <span className="block text-sm text-muted mt-0.5 leading-snug">{text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {/* Navigation */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.5fr_1fr_1.3fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <Link href="/" aria-label="PickJust, accueil" className="inline-flex">
            <span className="pj-logo-old"><Logo size={30} /></span>
            <span className="pj-logo-new"><Wordmark id="footer" className="h-14" /></span>
          </Link>
          <p className="text-sm text-muted mt-4 max-w-xs leading-relaxed">
            Le bon smartphone pour ton budget, au juste prix. Marché français, prix en euros, sans inscription et sans donnée personnelle collectée.
          </p>
          <Link href="/trouver" className="btn btn-primary mt-5 min-h-[44px] text-sm">Trouver mon smartphone</Link>
        </div>

        <nav aria-label={COLUMNS[0][0]}>
          <p className={heading}>{COLUMNS[0][0]}</p>
          <ul className="mt-4 space-y-2.5">
            {COLUMNS[0][1].map(([href, label]) => <li key={href}><Link href={href} className={link}>{label}</Link></li>)}
          </ul>
        </nav>

        <nav aria-label="Meilleurs smartphones par budget" className="col-span-2 order-last lg:order-none lg:col-span-1">
          <p className={heading}>Meilleurs par budget</p>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
            {GUIDE_BUDGETS.map((b) => (
              <li key={b}><Link href={`/meilleurs-smartphones/${b}`} className={link}>À {euros(b)}</Link></li>
            ))}
            <li className="col-span-2"><Link href="/meilleurs-smartphones" className={`${link} font-semibold`}>Tous les guides →</Link></li>
          </ul>
        </nav>

        <nav aria-label={COLUMNS[1][0]}>
          <p className={heading}>{COLUMNS[1][0]}</p>
          <ul className="mt-4 space-y-2.5">
            {COLUMNS[1][1].map(([href, label]) => <li key={href}><Link href={href} className={link}>{label}</Link></li>)}
          </ul>
        </nav>
      </div>

      {/* Barre légale */}
      <div className="border-t border-line">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
          <p>© {new Date().getFullYear()} PickJust · Les prix peuvent changer chez le vendeur : vérifie toujours le montant final avant de payer.</p>
          <a href="#contenu" className="inline-flex items-center gap-1.5 hover:text-red transition-colors shrink-0">Haut de page <span aria-hidden>↑</span></a>
        </div>
      </div>
    </footer>
  );
}
