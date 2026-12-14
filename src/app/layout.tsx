import Audience from "@/components/Audience";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";
import { NavLinks } from "@/components/NavLinks";
import { LocalStats } from "@/components/LocalStats";
import { Wordmark } from "@/components/Wordmark";
import { SiteFooter } from "@/components/SiteFooter";
import { HeaderSearch } from "@/components/HeaderSearch";
import { themeInitScript } from "@/lib/theme";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FavoritesPanel } from "@/components/FavoritesPanel";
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
  description: "Entre ton budget, précise tes besoins et découvre quel smartphone acheter, dans quel état et pourquoi.",
};

export const viewport: Viewport = { themeColor: "#060810", width: "device-width", initialScale: 1 };



export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-theme="dark" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Photos fabricant servies par Icecat : connexion ouverte dès l'en-tête pour gagner le temps de poignée de main. */}
        <link rel="preconnect" href="https://images.icecat.biz" />
        <link rel="dns-prefetch" href="https://images.icecat.biz" />
      </head>
      <body className="premium min-h-screen flex flex-col">
        {process.env.NODE_ENV === "development" && <LocalStats />}
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn btn-secondary">
          Aller au contenu
        </a>
        <svg width="0" height="0" aria-hidden style={{position:"absolute"}}>
          <defs>
            <filter id="pj-matte" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -10 -10 -10 0 29.8" />
              <feMorphology operator="dilate" radius="1" />
              <feMorphology operator="erode" radius="2" />
              <feGaussianBlur stdDeviation="0.45" result="silhouette" />
              <feComposite in="SourceGraphic" in2="silhouette" operator="in" />
            </filter>
          </defs>
        </svg>
        <header className="bg-page/95 backdrop-blur-xl sticky top-0 z-40">
          <div className="pj-header mx-auto max-w-7xl px-4 sm:px-6 flex items-center gap-x-1 sm:gap-x-3 xl:gap-x-6 h-14 sm:h-16">
            <Link href="/" aria-label="PICKJUST, accueil" className="shrink-0">
              <Wordmark id="header" tagline={false} className="h-[18px] sm:h-7" />
            </Link>
            <HeaderSearch />
            <NavLinks />
            <div className="flex items-center shrink-0 gap-0 sm:gap-1">
              <FavoritesPanel />
              <ThemeToggle />
            </div>
          </div>
          <div className="pj-tricolore" aria-hidden="true" />
        </header>
        <main id="contenu" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <Audience />
      </body>
    </html>
  );
}
