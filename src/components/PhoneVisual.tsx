"use client";
/* eslint-disable @next/next/no-img-element */

import { rangeCutout } from "@/lib/range-photo";
import { useState } from "react";
import type { Crop, Visual } from "@/lib/visual";
import { failedBeforeHydration, localPhoto } from "@/lib/photo-path";

/**
 * Vitrine (cadre 100 × 136 des cartes) : place la zone utile de la photo dans la même boîte pour tous les modèles
 * (84 % de large, 82 % de haut), quelle que soit la marge blanche ou la proportion de l'image d'origine.
 */
function stageCropStyle(c: Crop): React.CSSProperties {
  const FW = 100, FH = 136, TW = 84, TH = FH * 0.82, CX = 50, CY = FH * 0.06 + TH / 2;
  const ca = (c.w * c.ar) / c.h;
  const [cw, ch] = ca > TW / TH ? [TW, TW / ca] : [TH * ca, TH];
  const iw = cw / c.w, ih = ch / c.h;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return { left: pct(CX - cw / 2 - c.x * iw, FW), top: pct(CY - ch / 2 - c.y * ih, FH), width: pct(iw, FW), height: pct(ih, FH) };
}

/**
 * Cadre visuel uniforme (même fond, même cadrage, image entière) pour toutes les cartes.
 * Les fonds blancs des visuels fabricant se fondent dans le cadre (mix-blend multiply).
 * Sans visuel autorisé : silhouette générique neutre, sans nom du modèle (déjà dans le titre), toujours légendée
 * « Illustration » pour ne jamais passer pour une photo du produit.
 * Si l'image distante ne charge pas, l'illustration locale prend le relais.
 */
export function PhoneVisual({ visual, alt, range = false, className = "", caption = true, refurb = false, stage = false, bare = false, showcase = false, eager = false }: { visual: Visual; alt: string; range?: boolean; className?: string; caption?: boolean; refurb?: boolean; stage?: boolean; bare?: boolean; showcase?: boolean; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  // WebP servi par le site (src/lib/photo-path.ts) ; s'il manque, l'adresse d'origine, puis l'illustration.
  const [noLocal, setNoLocal] = useState(false);
  const local = visual.type === "photo" && !noLocal ? localPhoto(visual.src, "s") : null;
  const showIllustration = visual.type === "illustration" || broken;
  const src = visual.type === "photo" && !broken ? local ?? visual.src : visual.type === "photo" ? visual.fallback : visual.src;
  const [cutout, setCutout] = useState<{ src: string; url: string }>();
  function preparePhoto(img: HTMLImageElement) {
    if (!range || !local || showIllustration || cutout?.src === src || img.getAttribute("src") !== local) return;
    try {
      const url = rangeCutout(img);
      if (url) setCutout({ src, url });
    } catch { /* Si le navigateur bloque le canvas, conserver la photo. */ }
  }
  const wide = src.includes("/pliable");
  const cropped = stage && !showIllustration && visual.type === "photo" && !!visual.crop;
  // `bare` : illustration posée directement sur la carte (sans vitrine ni légende visible, le texte reste dans alt).
  const naked = (bare || showcase) && showIllustration;
  // Vue de face détourée (WebP) : affichée entière comme une photo, sans le zoom ni le recadrage des dessins SVG.
  const flat = showIllustration && src.endsWith(".webp");
  return (
    <div data-art={showIllustration ? "drawing" : "product"} data-display={showcase ? (showIllustration ? "generic" : "photo") : undefined} style={{ containerType: "inline-size" }} className={`relative overflow-hidden ${naked ? "" : stage ? "bg-stage" : "bg-visual"} ${className}`}>
      {/* Vitrine : ombre portée douce sous le téléphone. */}
      {stage && !naked && <span aria-hidden className="absolute left-[26%] right-[26%] bottom-[7%] h-[4%] rounded-[50%] bg-black/20 blur-[5px]" />}
      <img
        src={range && cutout?.src === src ? cutout.url : src}
        onLoad={range ? e => preparePhoto(e.currentTarget) : undefined}
        alt={showIllustration ? `Illustration indicative (${alt})` : alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        ref={(el) => {
          failedBeforeHydration(el, () => setNoLocal(true));
          if (el?.complete && el.naturalWidth) preparePhoto(el);
        }}
        onError={() => (local ? setNoLocal(true) : setBroken(true))}
        style={cropped ? stageCropStyle(visual.crop!) : showIllustration && visual.tint ? { filter: visual.tint + (flat ? " drop-shadow(0 8px 10px rgba(0,0,0,.24))" : "") } : undefined}
        className={cropped ? "absolute max-w-none mix-blend-multiply" : flat ? `absolute inset-0 w-full h-full object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.3)] ${showcase ? "p-[3%]" : naked ? "p-[4%] pb-[14%]" : stage ? "px-[8%] pt-[6%] pb-[13%]" : "px-[10%] pt-[6%] pb-[16%]"}` : `absolute inset-0 w-full h-full ${stage && showIllustration && !naked ? "object-cover" : "object-contain"} ${naked ? "scale-[1.35] drop-shadow-[0_10px_14px_rgba(0,0,0,0.35)]" : stage ? (showIllustration ? (wide ? "pb-[8%] scale-[1.08]" : "pt-0 pb-[14%] scale-[1.12] origin-[50%_40%]") : "px-[7%] pt-[7%] pb-[12%] mix-blend-multiply") : showIllustration ? (caption ? "px-[10%] pt-[8%] pb-[16%]" : "p-[10%] pb-[18%]") : "p-[6%] mix-blend-multiply"}`}
      />
      {/* Offre reconditionnée : la photo montre le modèle, pas l'exemplaire vendu. */}
      {!showIllustration && refurb && (
        <span className="absolute bottom-1 inset-x-0 text-center text-[9px] leading-none font-semibold text-black/55">Visuel du modèle</span>
      )}
    </div>
  );
}
