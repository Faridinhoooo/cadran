import type { CameraLayout } from "./camera-layout";
import { drawingSizes } from "./drawing-sizes";
import { cameraProfile } from "./camera-profiles";

// Hauteur, largeur, épaisseur en mm et référence de la fiche Apple.
// Données de dessin uniquement, sans effet sur la sélection ni sur les prix.
const sizes: Record<string, [number, number, number, number]> = {
  "12-mini": [131.5, 64.2, 7.4, 111877], "12": [146.7, 71.5, 7.4, 111876],
  "12-pro": [146.7, 71.5, 7.4, 111875], "12-pro-max": [160.8, 78.1, 7.4, 111874],
  "13-mini": [131.5, 64.2, 7.65, 111873], "13": [146.7, 71.5, 7.65, 111872],
  "13-pro": [146.7, 71.5, 7.65, 111871], "13-pro-max": [160.8, 78.1, 7.65, 111870],
  "14": [146.7, 71.5, 7.8, 111850], "14-plus": [160.8, 78.1, 7.8, 111854],
  "14-pro": [147.5, 71.5, 7.85, 111849], "14-pro-max": [160.7, 77.6, 7.85, 111846],
  "se-2022": [138.4, 67.3, 7.3, 111866],
};

export function phoneShape(id: string, layout: CameraLayout) {
  const apple = id.startsWith("apple-iphone-");
  const model = apple ? id.slice("apple-iphone-".length) : "";
  const legacy = sizes[model];
  const drawing = drawingSizes[id];
  const size = legacy ?? drawing?.mm;
  const pro = model.includes("-pro");
  const se = model === "se-2022";
  const pixel = /^google-pixel-\d+a?(?:-pro(?:-xl)?)?$/.test(id);
  const ultra = /^samsung-galaxy-s\d+-ultra/.test(id);
  const diagonal = /^1[345](-mini|-plus)?$/.test(model);
  const notch = /^1[23]|^14(-plus)?$|^16e$/.test(model);
  const profile = cameraProfile(id);
  const camera = { ...(profile ?? layout) };
  if (legacy || diagonal) {
    camera.island = se ? "none" : "square";
    camera.position = "tl";
    camera.arrange = pro ? "triangle" : "column";
    camera.rings = se ? 1 : pro ? 3 : 2;
    camera.front = "pill";
    camera.verified = null;
  }
  if (pixel) camera.rings = /-pro|pixel-1[01]$/.test(id) ? 3 : 2;
  if (id === "google-pixel-9a" || id === "google-pixel-10a") camera.position = "tl";
  if (ultra) camera.rings = 4;
  if (id === "samsung-galaxy-s25-edge") camera.rings = 2;
  if (/^samsung-galaxy-s22(-plus)?$/.test(id)) camera.island = "pill-v";
  return { id, apple, pro, pixel, ultra, diagonal, notch, se, camera, size,
    source: legacy ? "https://support.apple.com/fr-fr/" + legacy[3] : drawing?.source ?? null,
    supported: !!(legacy || profile || layout.verified || /^1[56]-pro/.test(model)),
  };
}

/** Le moteur dessine le téléphone ouvert. Les proportions génériques ne sont jamais publiées comme mesures. */
export function drawingGeometry(shape: ReturnType<typeof phoneShape>, specs: Record<string,unknown>, form: string | null) {
  const [h,w,t] = shape.size ?? [Number(specs.height_mm), Number(specs.width_mm), Number(specs.thickness_mm)];
  const closed = (form==="clapet" && h<120) || (form==="pliable" && w<100);
  if (!closed && [h,w,t].every(v=>Number.isFinite(v) && v>0))
    return {heightMm:h,widthMm:w,thicknessMm:t,approximate:false};
  const book = form==="pliable", flip = form==="clapet";
  return {heightMm:closed && flip ? h*2 : h || (flip?170:160),
    widthMm:closed && book ? w*2 : w || (book?145:74),
    thicknessMm:closed ? t/2 || 7 : t || 8, approximate:true};
}
