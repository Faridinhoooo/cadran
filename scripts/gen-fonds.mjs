// Génère les illustrations « fonds d'écran » : la silhouette générique PickJust (smartphone, pliable, clapet)
// avec un fond d'écran abstrait original, attribué à chaque modèle de façon stable (voir illustrationFor).
// Aucun logo, aucune interface de fabricant : des formes et des dégradés dessinés ici.
// Usage : node scripts/gen-fonds.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SHAPES = ["smartphone", "pliable", "clapet"];

// Chaque fond est dessiné dans une boîte 100 × 200 (portrait), puis étiré sur l'écran.
const W = [
  // 0 — rubans de soleil couchant
  `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0b2e"/><stop offset="1" stop-color="#3a0f2a"/></linearGradient>
   <linearGradient id="r1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ff2e88"/></linearGradient>
   <linearGradient id="r2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff5e62"/></linearGradient></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <path d="M-20 70 C20 40 60 120 120 80 L120 120 C60 160 20 80 -20 110Z" fill="url(#r1)" opacity=".9"/>
   <path d="M-20 120 C30 90 70 170 120 130 L120 150 C70 190 30 115 -20 145Z" fill="url(#r2)" opacity=".75"/>`,
  // 1 — aurore boréale
  `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#03141a"/><stop offset="1" stop-color="#07323a"/></linearGradient>
   <linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3dffb5" stop-opacity="0"/><stop offset=".5" stop-color="#3dffb5" stop-opacity=".8"/><stop offset="1" stop-color="#1fa3ff" stop-opacity="0"/></linearGradient>
   <filter id="f"><feGaussianBlur stdDeviation="4"/></filter></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <g filter="url(#f)"><path d="M10 20 C30 60 0 110 25 180 L40 180 C20 110 50 60 30 20Z" fill="url(#a)"/>
   <path d="M55 10 C75 70 45 120 70 190 L82 190 C60 120 90 70 68 10Z" fill="url(#a)" opacity=".7"/></g>
   <circle cx="20" cy="30" r=".8" fill="#fff"/><circle cx="80" cy="45" r=".6" fill="#fff"/><circle cx="60" cy="20" r=".5" fill="#fff"/>`,
  // 2 — galaxie en spirale
  `<defs><radialGradient id="b" cx=".5" cy=".55" r=".8"><stop offset="0" stop-color="#6b2fd6"/><stop offset=".45" stop-color="#22105a"/><stop offset="1" stop-color="#07051a"/></radialGradient>
   <filter id="f"><feGaussianBlur stdDeviation="1.5"/></filter></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <g fill="none" stroke-linecap="round" filter="url(#f)">
   <path d="M50 110 C70 110 75 85 55 80 C30 75 25 110 45 125 C70 145 95 110 85 80" stroke="#ff9de2" stroke-width="3" opacity=".8"/>
   <path d="M50 110 C30 110 25 135 45 140 C70 145 75 110 55 95 C30 75 5 110 15 140" stroke="#8fd0ff" stroke-width="2.5" opacity=".7"/></g>
   <circle cx="50" cy="110" r="5" fill="#fff" opacity=".85" filter="url(#f)"/>
   <circle cx="15" cy="40" r=".7" fill="#fff"/><circle cx="85" cy="30" r=".9" fill="#fff"/><circle cx="70" cy="170" r=".6" fill="#fff"/><circle cx="25" cy="180" r=".8" fill="#fff"/>`,
  // 3 — pétales pastel
  `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8c6fd6"/><stop offset="1" stop-color="#c9b6ff"/></linearGradient></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <g transform="translate(50 115)">
   <ellipse rx="22" ry="60" fill="#a77bff" opacity=".45" transform="rotate(-25)"/>
   <ellipse rx="22" ry="60" fill="#ff8fd1" opacity=".45" transform="rotate(20)"/>
   <ellipse rx="18" ry="50" fill="#7bc8ff" opacity=".4" transform="rotate(65)"/>
   <ellipse rx="18" ry="50" fill="#ffffff" opacity=".35" transform="rotate(-70)"/></g>`,
  // 4 — dunes
  `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9824a"/><stop offset="1" stop-color="#f4a261"/></linearGradient></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <circle cx="68" cy="88" r="13" fill="#fff4e0" opacity=".9"/>
   <path d="M0 120 C30 100 60 135 100 110 L100 200 L0 200Z" fill="#e76f51" opacity=".75"/>
   <path d="M0 145 C35 125 65 165 100 140 L100 200 L0 200Z" fill="#c4523a" opacity=".85"/>
   <path d="M0 172 C40 155 70 190 100 168 L100 200 L0 200Z" fill="#8e3b2e"/>`,
  // 5 — océan profond
  `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a2a5c"/><stop offset="1" stop-color="#021024"/></linearGradient></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <path d="M0 90 C25 80 50 100 75 88 C88 82 95 86 100 84 L100 200 L0 200Z" fill="#1565c0" opacity=".55"/>
   <path d="M0 120 C25 108 55 132 80 116 C90 110 96 114 100 112 L100 200 L0 200Z" fill="#1e88e5" opacity=".45"/>
   <path d="M0 150 C30 138 60 165 100 145 L100 200 L0 200Z" fill="#4fc3f7" opacity=".35"/>`,
  // 6 — lignes néon
  `<rect width="100" height="200" fill="#07070c"/>
   <defs><filter id="f"><feGaussianBlur stdDeviation="1.2"/></filter></defs>
   <g fill="none" stroke-width="2.2" stroke-linecap="round">
   <path d="M-10 60 C30 20 70 140 110 90" stroke="#00e5ff" filter="url(#f)"/><path d="M-10 60 C30 20 70 140 110 90" stroke="#b9f6ff" stroke-width=".8"/>
   <path d="M-10 120 C40 80 60 190 110 140" stroke="#ff2bd6" filter="url(#f)"/><path d="M-10 120 C40 80 60 190 110 140" stroke="#ffc2f2" stroke-width=".8"/></g>`,
  // 7 — marbre fluide bleu et or
  `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1b4c"/><stop offset="1" stop-color="#1b3a8a"/></linearGradient>
   <filter id="f"><feGaussianBlur stdDeviation=".8"/></filter></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <g fill="none" stroke-linecap="round" filter="url(#f)">
   <path d="M-10 40 C40 70 20 110 60 120 C90 128 80 170 110 190" stroke="#f5c86a" stroke-width="5" opacity=".85"/>
   <path d="M-10 70 C30 90 15 140 55 150 C80 156 85 185 110 200" stroke="#fff3cf" stroke-width="2" opacity=".6"/>
   <path d="M20 -10 C60 30 40 70 90 80" stroke="#5f8dff" stroke-width="7" opacity=".5"/></g>`,
  // 8 — bulles bokeh
  `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6a88"/><stop offset="1" stop-color="#6a5cff"/></linearGradient></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <g fill="#fff"><circle cx="25" cy="50" r="16" opacity=".18"/><circle cx="78" cy="90" r="22" opacity=".14"/><circle cx="35" cy="140" r="12" opacity=".22"/>
   <circle cx="80" cy="170" r="9" opacity=".25"/><circle cx="60" cy="30" r="6" opacity=".3"/><circle cx="12" cy="185" r="14" opacity=".15"/></g>`,
  // 9 — ruban vert émeraude
  `<defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8ff5c"/><stop offset="1" stop-color="#00a86b"/></linearGradient></defs>
   <rect width="100" height="200" fill="#061a14"/>
   <path d="M-10 30 C50 30 60 90 30 110 C0 130 20 190 110 175 L110 195 C10 210 -20 140 15 110 C40 90 35 50 -10 50Z" fill="url(#r)" opacity=".9"/>`,
  // 10 — crépuscule en montagne
  `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1055"/><stop offset=".6" stop-color="#d4418e"/><stop offset="1" stop-color="#ffb88c"/></linearGradient></defs>
   <rect width="100" height="200" fill="url(#b)"/>
   <circle cx="50" cy="120" r="18" fill="#ffe3b3" opacity=".9"/>
   <path d="M0 150 L25 118 L45 140 L70 105 L100 145 L100 200 L0 200Z" fill="#3a1a4f"/>
   <path d="M0 170 L30 145 L55 165 L80 140 L100 160 L100 200 L0 200Z" fill="#1d0b2b"/>`,
  // 11 — prisme géométrique
  `<rect width="100" height="200" fill="#1c2333"/>
   <g opacity=".9"><path d="M0 0 L60 0 L0 70Z" fill="#3b4a6b"/><path d="M60 0 L100 0 L100 60 L40 90Z" fill="#56709e"/>
   <path d="M0 70 L40 90 L0 140Z" fill="#7d95c4"/><path d="M40 90 L100 60 L100 150 L60 130Z" fill="#2f3c58"/>
   <path d="M0 140 L60 130 L30 200 L0 200Z" fill="#9db4e0"/><path d="M60 130 L100 150 L100 200 L30 200Z" fill="#4a5f8a"/></g>`,
];

mkdirSync("public/illustrations/fonds", { recursive: true });
for (const shape of SHAPES) {
  const base = readFileSync(`public/illustrations/${shape}-nuit.svg`, "utf8");
  const m = base.match(/<clipPath id="screen"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
  if (!m) throw new Error(`écran introuvable : ${shape}`);
  const [x, y, w, h] = m.slice(1).map(Number);
  // Paysage (pliable) : le fond 100 × 200 est couché pour garder ses proportions.
  const fit = w > h ? `translate(${x} ${y + h}) rotate(-90) scale(${h / 100} ${w / 200})` : `translate(${x} ${y}) scale(${w / 100} ${h / 200})`;
  W.forEach((wall, i) => {
    const p = `w${i}`; // identifiants propres au fichier
    const body = wall.replace(/id="(\w+)"/g, `id="${p}$1"`).replace(/url\(#(\w+)\)/g, `url(#${p}$1)`);
    const lines = base.split("\n").filter((l) => !/url\(#wall\)|url\(#glow1\)|url\(#glow2\)|fill-opacity="0\.08"/.test(l));
    const out = lines.join("\n").replace(/(<g clip-path="url\(#screen\)">)/, `$1\n    <g transform="${fit}">${body}</g>\n    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" fill-opacity=".12"/>`);
    writeFileSync(`public/illustrations/fonds/${shape}-${i}.svg`, out);
  });
}
console.log(`${SHAPES.length * W.length} illustrations écrites dans public/illustrations/fonds/`);
