import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { CONTACT_EMAIL } from "@/lib/site-config";

const heading = "text-[11px] font-bold uppercase tracking-[0.12em] text-muted";
/** Pied de page minimaliste : logo complet, contact, trois colonnes. Les guides par budget restent accessibles via « Guides par budget ». */
const COLUMNS: [title: string, links: [href: string, label: string][]][] = [
  ["Découvrir", [["/trouver", "Trouver mon smartphone"], ["/catalogue", "Catalogue"], ["/comparer", "Comparer"], ["/esim", "eSIM de voyage"], ["/meilleurs-smartphones", "Guides par budget"], ["/suivis", "Mes suivis de prix"]]],
  ["PickJust", [["/a-propos", "À propos"], ["/couverture", "Sources et méthode"], ["/classement", "Comment nous classons"], ["/contact", "Contact"]]],
  ["Informations", [["/mentions-legales", "Mentions légales"], ["/confidentialite", "Confidentialité"]]],
];
const pLink = "text-sm text-muted hover:text-text transition-colors";

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-page border-t border-line">
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-12 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1">
          <Link href="/" aria-label="PickJust, accueil" className="inline-flex"><Wordmark id="footer" className="h-16" /></Link>
          <p className="text-sm text-muted mt-4 max-w-xs leading-relaxed">Comparateur indépendant de smartphones pour le marché français.</p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="inline-block mt-3 text-sm font-medium underline underline-offset-4 decoration-line hover:decoration-text">{CONTACT_EMAIL}</a>
        </div>
        {COLUMNS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <p className={heading}>{title}</p>
            <ul className="mt-4 space-y-2.5">
              {links.map(([href, label]) => <li key={href}><Link href={href} className={pLink}>{label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
          <p>© {new Date().getFullYear()} PickJust · Les prix peuvent changer chez le vendeur : vérifie toujours le montant final avant de payer.</p>
          <div className="flex items-center gap-4 shrink-0">
            <span className="tabular-nums" title={process.env.NEXT_PUBLIC_SITE_COMMIT ? `Code de mise en ligne : ${process.env.NEXT_PUBLIC_SITE_COMMIT}` : undefined}>
              Version {process.env.NEXT_PUBLIC_SITE_VERSION}
            </span>
            <a href="#contenu" className="inline-flex items-center gap-1.5 hover:text-text transition-colors">Haut de page <span aria-hidden>↑</span></a>
          </div>
        </div>
      </div>
    </footer>
  );
}
