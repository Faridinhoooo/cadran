import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import pkg from "./package.json";

const isDev = process.env.NODE_ENV !== "production";

// La balise de mesure Google est chargée par Audience après consentement.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://cdn.jsdelivr.net${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://upload.wikimedia.org https://thumb.wikimedia.org https://images.icecat.biz",
  "font-src 'self'",
  `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://cdn.jsdelivr.net${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/** Code exact du commit mis en ligne (Vercel) ou, en local, du commit en cours : affiché au survol du numéro de version. */
function commitCode(): string {
  let sha = process.env.VERCEL_GIT_COMMIT_SHA ?? "";
  if (!sha) {
    try {
      sha = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {}
  }
  return sha.slice(0, 7);
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Numéro de version (règle dans AGENTS.md) et code du commit, affichés en pied de page.
  env: {
    NEXT_PUBLIC_SITE_VERSION: pkg.version,
    NEXT_PUBLIC_SITE_COMMIT: commitCode(),
  },
  // La base SQLite et les sources éditoriales sont lues à l'exécution : elles doivent être embarquées
  // dans chaque fonction serveur déployée (Vercel).
  outputFileTracingIncludes: {
    "/**": ["./data/catalog.db", "./data/sources/**/*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Ancienne adresse de production : redirection permanente vers le domaine officiel (chemin et paramètres conservés).
  // Les adresses de prévisualisation propres à chaque déploiement ne sont pas concernées.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "pickjust.vercel.app" }], destination: "https://pickjust.fr/:path*", permanent: true }];
  },
};

export default nextConfig;
