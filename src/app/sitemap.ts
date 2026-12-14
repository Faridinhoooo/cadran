import { travelGuides } from "@/lib/travel-guides";
import type { MetadataRoute } from "next";
import { allModels } from "@/lib/queries";
import { siteConfig } from "@/lib/site-config";
import { GUIDE_BUDGETS } from "@/lib/budget-guide";
import { altPool } from "@/lib/alt-pool";
import { duelPairs, duelSlug } from "@/lib/insights";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteConfig().url.replace(/\/$/, "");
  const now = new Date();
  const pages = ["", "/esim", ...travelGuides.map(g=>"/esim/"+g.slug), "/trouver", "/catalogue", "/couverture", "/classement", "/a-propos", "/contact", "/mentions-legales", "/confidentialite"].map((p) => ({
    url: `${base}${p}`, lastModified: now, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.6,
  }));
  const models = allModels().map((m) => ({ url: `${base}/telephone/${m.id}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 }));
  const guides = ["/meilleurs-smartphones", ...GUIDE_BUDGETS.map((b) => `/meilleurs-smartphones/${b}`)].map((p) => ({
    url: `${base}${p}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.9,
  }));
  // Duels « X vs Y » : chaque modèle face à ses alternatives (pas toutes les paires possibles).
  const duels = duelPairs(altPool()).map(([a, b]) => ({ url: `${base}/duel/${duelSlug(a, b)}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.5 }));
  return [...pages, ...guides, ...models, ...duels];
}
