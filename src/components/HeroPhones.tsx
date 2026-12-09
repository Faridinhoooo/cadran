"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Décor de l'accueil : deux smartphones génériques. L'écran verrouillé (HTML en perspective sur la vitre) n'apparaît
 * qu'avec les images, pour ne jamais afficher la date et l'heure seules pendant le chargement.
 */
export function HeroPhones() {
  const face = useRef<HTMLImageElement>(null), dos = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(0);
  // Affichage après décodage complet des deux images (pas seulement leur téléchargement), y compris depuis le cache.
  useEffect(() => {
    for (const img of [face.current, dos.current]) img?.decode().then(() => setReady((n) => n + 1), () => setReady((n) => n + 1));
  }, []);
  const show = ready >= 2;
  return (
    <div className={`transition-opacity duration-500 ${show ? "opacity-100" : "opacity-0"}`}>
      <div className="hero-halo hero-halo-l" />
      <div className="hero-halo hero-halo-r" />
      {/* Téléphone de face : image d'origine 900 × 2073, agrandie par Real-ESRGAN → --k. */}
      <div className="absolute top-24 left-2 xl:left-[3%] 2xl:left-[9%] w-[190px] xl:w-[220px] [--k:0.2111] xl:[--k:0.2444] -rotate-[4deg] drop-shadow-[0_30px_40px_rgba(0,0,0,0.2)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- visuel décoratif local, déjà optimisé en WebP */}
        <img ref={face} src="/illustrations/accueil-face.webp" alt="" width={900} height={2073} decoding="async" className="w-full h-auto" />
        <div className="hero-lock">
          <span className="hero-lock-date">samedi 5 décembre</span>
          <span className="hero-lock-time">12:30</span>
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- visuel décoratif local, déjà optimisé en WebP */}
      <img ref={dos} src="/illustrations/accueil-dos.webp" alt="" width={900} height={2073} decoding="async" className="absolute top-32 right-2 xl:right-[3%] 2xl:right-[9%] w-[190px] xl:w-[220px] rotate-[5deg] h-auto drop-shadow-[0_30px_40px_rgba(0,0,0,0.2)]" />
    </div>
  );
}
