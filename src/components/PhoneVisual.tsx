"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import type { Visual } from "@/lib/visual";

/**
 * Cadre visuel uniforme (même fond, même cadrage, image entière) pour toutes les cartes.
 * Les fonds blancs des visuels fabricant se fondent dans le cadre (mix-blend multiply).
 * Sans visuel autorisé : silhouette générique neutre, sans nom du modèle (déjà dans le titre), toujours légendée
 * « Illustration » pour ne jamais passer pour une photo du produit.
 * Si l'image distante ne charge pas, l'illustration locale prend le relais.
 */
export function PhoneVisual({ visual, alt, className = "", caption = true, refurb = false }: { visual: Visual; alt: string; className?: string; caption?: boolean; refurb?: boolean }) {
  const [broken, setBroken] = useState(false);
  const showIllustration = visual.type === "illustration" || broken;
  const src = visual.type === "photo" && !broken ? visual.src : visual.type === "photo" ? visual.fallback : visual.src;
  return (
    <div style={{ containerType: "inline-size" }} className={`relative overflow-hidden bg-visual ${className}`}>
      <img
        src={src}
        alt={showIllustration ? `Illustration indicative (${alt})` : alt}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className={`absolute inset-0 w-full h-full object-contain ${showIllustration ? (caption ? "px-[10%] pt-[8%] pb-[16%]" : "p-[10%] pb-[18%]") : "p-[6%] mix-blend-multiply"}`}
      />
      {showIllustration && (
        <span className={`absolute bottom-1 inset-x-0 text-center leading-none font-semibold text-black/50 ${caption ? "text-[9px]" : "text-[7px] uppercase tracking-wide"}`}>
          {caption ? "Illustration indicative" : "Illustration"}
        </span>
      )}
      {/* Offre reconditionnée : la photo montre le modèle, pas l'exemplaire vendu. */}
      {!showIllustration && refurb && (
        <span className="absolute bottom-1 inset-x-0 text-center text-[9px] leading-none font-semibold text-black/55">Visuel du modèle</span>
      )}
    </div>
  );
}
