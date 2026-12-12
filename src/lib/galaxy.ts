// Positionnement commercial uniquement. Le numéro de génération n’est pas un indice de vitesse.
export function galaxyRange(m: { brand_id: string; name: string }) {
  if (m.brand_id !== "samsung") return null;
  const name = m.name.replace(/^Samsung\s+/i, "");
  const a = /^Galaxy A([0-9])([0-9])(?=\s|$)/i.exec(name);
  if (a) return { family: "A", line: `A${a[1]}x`, generation: Number(a[2]), label: `Galaxy A · série A${a[1]}x` };
  const s = /^Galaxy S(\d{2})(\+)?(?:\s+(FE|Ultra|Plus|Edge))?(?=\s|$)/i.exec(name);
  if (!s) return null;
  const variant = s[2] ? "+" : s[3] ?? "";
  return { family: "S", line: "S" + variant, generation: Number(s[1]), label: variant ? `Galaxy S · ${variant}` : "Galaxy S" };
}

// Une fiche qui ne mentionne que le mode maximal 8K ne décrit pas les cadences en 4K.
export const videoSources: Record<string, { video: string; source: string; url: string }> = {
  "samsung-galaxy-s22": {
    video: "8K à 24 i/s, 4K à 60 i/s",
    source: "Clubic – Test des Galaxy S22 et S22+",
    url: "https://www.clubic.com/pro/entreprises/samsung/test-produit-410937-test-samsung-galaxy-s22-s22-une-evolution-trop-timide.html",
  },
};
