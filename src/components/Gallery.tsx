"use client";
/* eslint-disable @next/next/no-img-element */

import { createElement, useState } from "react";
import { illustrationFor, illustrationTint } from "@/lib/visual";
import { failedBeforeHydration, localPhoto } from "@/lib/photo-path";
import { Phone3D, type Phone3DProps } from "./Phone3D";
import { elide } from "@/lib/elide";

export interface GalleryMedia {
  id: number;
  kind: "photo" | "3d";
  view: string | null;
  url: string;
  thumb_url: string | null;
  license: string;
  author: string | null;
  source_url: string;
  provider: string;
  color: string | null;
}

/** Image affichée en grand : haute définition Icecat (vignette 500 px réservée à la navigation) ; autres sources : version déjà réduite. */
const large = (p: GalleryMedia) => (p.provider === "Icecat" ? p.url : p.thumb_url ?? p.url);
/** Version WebP servie par le site quand elle existe (src/lib/photo-path.ts), sinon l'adresse d'origine. */
const webp = (url: string, size: "s" | "l", skip: boolean) => (!skip && localPhoto(url, size)) || url;

const VIEW: Record<string, string> = { face: "Face", dos: "Dos", profil: "Profil", autre: "Vue" };
const MV_SRC = "https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js";

let mvLoading: Promise<void> | null = null;
function loadModelViewer(): Promise<void> {
  if (customElements.get("model-viewer")) return Promise.resolve();
  mvLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.type = "module";
    s.src = MV_SRC;
    s.onload = () => resolve();
    s.onerror = () => {
      mvLoading = null;
      reject(new Error("chargement impossible"));
    };
    document.head.appendChild(s);
  });
  return mvLoading;
}

export function Gallery({ name, media, form, mock, brandId, seed }: { name: string; media: GalleryMedia[]; form?: string | null; mock?: Phone3DProps | null; brandId?: string | null; seed?: string | null }) {
  const photos = media.filter((m) => m.kind === "photo");
  const model3d = media.find((m) => m.kind === "3d");
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<"photo" | "3d" | "chargement">("photo");
  const [err, setErr] = useState<string | null>(null);
  const [broken, setBroken] = useState<Set<number>>(new Set());
  const [noLocal, setNoLocal] = useState<Set<number>>(new Set());
  const cur = photos[idx];
  const [rotating, setRotating] = useState(!!mock && photos.length === 0);
  const [failed, setFailed] = useState(false);
  const drag = mock && !failed && mode === "photo";
  const photoIndex = (view: string) => photos.findIndex(item => item.view === view && !broken.has(item.id));
  const paired = photoIndex("face") >= 0 && photoIndex("dos") >= 0;

  async function open3d() {
    setErr(null);
    setMode("chargement");
    try {
      await loadModelViewer();
      setMode("3d");
    } catch {
      setErr("La vue 3D n'a pas pu être chargée. La photo reste disponible.");
      setMode("photo");
    }
  }

  const photo = (
      <div data-gallery={cur?.provider==="Icecat" && mode!=="3d" ? "studio":"other"} className="relative aspect-[4/3] sm:aspect-square bg-transparent grid place-items-center overflow-hidden cut">
        {mode === "3d" && model3d ? (
          createElement("model-viewer", {
            src: model3d.url,
            alt: elide(`Modèle 3D du ${name}`),
            "camera-controls": "",
            "touch-action": "pan-y",
            style: { width: "100%", height: "100%" },
            onError: () => {
              setErr("La vue 3D n'a pas pu être affichée. La photo reste disponible.");
              setMode("photo");
            },
          })
        ) : cur && !broken.has(cur.id) && !(cur.provider==="Icecat" && noLocal.has(cur.id)) ? (
          <img draggable={false} ref={(el) => failedBeforeHydration(el, () => setNoLocal((s) => (s.has(cur.id) ? s : new Set(s).add(cur.id))))} src={webp(large(cur), "l", noLocal.has(cur.id))} alt={`${name} — ${VIEW[cur.view ?? "autre"]?.toLowerCase() ?? "vue"}`} fetchPriority="high" decoding="async" className="absolute inset-0 w-full h-full object-contain p-[3%]"
            onError={() => (!noLocal.has(cur.id) && localPhoto(large(cur), "l") ? setNoLocal((s) => new Set(s).add(cur.id)) : setBroken((b) => new Set(b).add(cur.id)))} />
        ) : (
          // Sans photo autorisée : même rendu que la carte du catalogue (fond d'écran abstrait propre au modèle),
          // sans légende visible ; le texte « Illustration indicative » reste dans alt.
          <img draggable={false} style={{filter: illustrationTint(brandId, seed)}} src={illustrationFor(form, brandId, seed)} alt={`Illustration indicative (${name})`} fetchPriority="high" className="absolute inset-0 w-full h-full object-contain p-[7%] drop-shadow-[0_14px_18px_rgba(0,0,0,0.3)]" />
        )}
        {mode === "chargement" && <p className="absolute inset-0 grid place-items-center bg-transparent text-text font-bold" role="status">Chargement de la vue 3D…</p>}
      </div>

  );
  return (
    <div>
      {drag ? <Phone3D key={seed} {...mock} varyWallpaper={photos.length === 0 && !model3d} photoView={cur?.view} active={rotating} onActive={setRotating}
        onSnap={paired ? view => setIdx(photoIndex(view)) : undefined} onFail={() => {
        setRotating(false);
        setFailed(true);
        setErr("La rotation 3D est indisponible sur cet appareil.");
      }}>{photo}</Phone3D> : photo}
      {photos.length > 1 && mode !== "3d" && !rotating && (
        <div className="relative flex gap-2 mt-3 overflow-x-auto sm:flex-wrap pb-1" role="group" aria-label="Vues disponibles">
          {photos.map((p, i) => p.provider==="Icecat" && noLocal.has(-p.id) ? null : (
            <button data-gallery={p.provider==="Icecat"?"studio":"other"} key={p.id} type="button" onClick={() => setIdx(i)} aria-pressed={i === idx} className={`relative shrink-0 w-16 h-16 bg-transparent rounded-xl overflow-hidden border-2 ${i === idx ? "border-[var(--pj-blue)]" : "border-transparent"}`}>
              <img draggable={false} ref={(el) => failedBeforeHydration(el, () => setNoLocal((s) => (s.has(-p.id) ? s : new Set(s).add(-p.id))))} src={webp(p.thumb_url ?? p.url, "s", noLocal.has(-p.id))} onError={() => setNoLocal((s) => new Set(s).add(-p.id))} alt="" loading="lazy" decoding="async" className="w-full h-full object-contain" />
              <span className="sr-only">Afficher la vue {VIEW[p.view ?? "autre"]} {i + 1}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-3 mt-3">
        {model3d && mode !== "3d" && (
          <button type="button" className="btn btn-ghost min-h-[44px] text-sm" onClick={open3d}>Voir en 3D</button>
        )}
        {mode === "3d" && (
          <button type="button" className="btn btn-ghost min-h-[44px] text-sm" onClick={() => setMode("photo")}>Revenir à la photo</button>
        )}
      </div>
      {err && <p role="alert" className="text-sm text-warn mt-2">{err}</p>}

      {cur && !rotating && mode !== "3d" && (
        <p className="text-xs text-muted mt-2">
          {VIEW[cur.view ?? "autre"]} · Photo {cur.author ? `: ${cur.author}` : ""}, {cur.license}, via{" "}
          <a href={cur.source_url} className="underline" target="_blank" rel="noopener noreferrer">{cur.provider}</a>. Le coloris illustré peut différer du coloris sélectionné.
        </p>
      )}
    </div>
  );
}
