import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";
import { NavLinks } from "@/components/NavLinks";
import { Wordmark } from "@/components/Wordmark";
import { SiteFooter } from "@/components/SiteFooter";
import { HeaderSearch } from "@/components/HeaderSearch";
import { ThemeToggle, themeInitScript } from "@/components/ThemeToggle";
import { siteUrl } from "@/lib/site-config";

// Polices intégrées au site (licence SIL OFL) : le build ne dépend plus du téléchargement depuis Google Fonts.
const display = localFont({ src: "./fonts/outfit.woff2", weight: "100 900", variable: "--font-display", display: "swap" });
const body = localFont({ src: "./fonts/inter.woff2", weight: "100 900", variable: "--font-body", display: "swap" });

// Image de partage (1200 × 630) aux couleurs de la charte PICKJUST ; le suffixe de version force les réseaux à la recharger.
const shareImage = { url: "/partage/pickjust-partage-v2.png", width: 1200, height: 630, alt: "PICKJUST — Le bon smartphone. Au juste prix." };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  openGraph: { type: "website", locale: "fr_FR", siteName: "PickJust", images: [shareImage] },
  twitter: { card: "summary_large_image", images: [shareImage.url] },
  applicationName: "PickJust",
  formatDetection: { telephone: false },
  title: { default: "PickJust — le bon smartphone pour ton budget", template: "%s · PickJust" },
  description: "Entre ton budget, réponds à 3 questions rapides et découvre quel smartphone acheter, dans quel état et pourquoi.",
};

export const viewport: Viewport = { themeColor: "#fafafa", width: "device-width", initialScale: 1 };



export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Photos fabricant servies par Icecat : connexion ouverte dès l'en-tête pour gagner le temps de poignée de main. */}
        <link rel="preconnect" href="https://images.icecat.biz" />
        <link rel="dns-prefetch" href="https://images.icecat.biz" />
      </head>
      <body className="premium min-h-screen flex flex-col">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn btn-secondary">
          Aller au contenu
        </a>
        <header className="border-b border-line bg-page/95 backdrop-blur-xl sticky top-0 z-40">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 flex items-center gap-x-1 sm:gap-x-6 h-14 sm:h-16">
            <Link href="/" aria-label="PICKJUST, accueil" className="shrink-0">
              <Wordmark id="header" tagline={false} className="h-[18px] sm:h-7" />
            </Link>
            <HeaderSearch />
            <NavLinks />
            <ThemeToggle />
          </div>
        </header>
        <main id="contenu" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
