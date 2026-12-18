"use client";

import { IconNext } from "@/components/Icons";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Favorite, useSaved } from "./StudioControls";
import { PhoneVisual } from "./PhoneVisual";
import type { Visual } from "@/lib/visual";

const MAX = 3;

export function FavoritesPanel() {
  const panel = useRef<HTMLDialogElement>(null);
  const items = Object.entries(useSaved()).reverse();
  const count = items.length;
  const [images, setImages] = useState<Record<string, Visual> | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const selected = selection.filter(id => items.some(([key]) => key === id));
  const [toast, setToast] = useState("");
  const path = usePathname();
  useEffect(() => { panel.current?.close(); }, [path]);

  useEffect(() => {
    let timer: number;
    function saved(e: Event) {
      const detail = (e as CustomEvent<{name:string; added:boolean}>).detail;
      if (!detail || panel.current?.open) return;
      window.clearTimeout(timer);
      setToast(detail.name + (detail.added ? " ajouté aux favoris" : " retiré des favoris"));
      timer = window.setTimeout(() => setToast(""), 3000);
    }
    window.addEventListener("pj-favorites", saved);
    return () => { window.clearTimeout(timer); window.removeEventListener("pj-favorites", saved); };
  }, []);

  function open() {
    setToast("");
    setSelection(items.slice(0, MAX).map(([id]) => id));
    panel.current?.showModal();
    if (count && !images) {
      fetch("/api/modeles/visuels")
        .then(r => r.ok ? r.json() : null)
        .then(setImages).catch(() => setImages(null));
    }
  }

  return <>
    <button type="button" onClick={open} aria-haspopup="dialog" aria-label={`Mes favoris (${count})`} title="Mes favoris"
      className="relative grid place-items-center w-10 h-11 rounded-full hover:bg-panel">
      <svg aria-hidden width="21" height="21" viewBox="0 0 24 24" fill={count ? "var(--pj-violet)" : "none"} stroke={count ? "var(--pj-violet)" : "currentColor"} strokeWidth="1.8">
        <path d="M12 21 3.8 13C-2 6.7 6.4.2 12 6.4 17.6.2 26 6.7 20.2 13Z"/>
      </svg>
      {count > 0 && <span aria-hidden className="absolute right-0 top-0 rounded-full bg-ink text-on-ink min-w-4 px-1 text-[10px] font-bold leading-4">{count}</span>}
    </button>
    <div role="status" className="absolute top-full mt-2 right-3">
      {toast && <button type="button" onClick={open} className="bg-panel border border-line rounded-2xl shadow-xl text-sm px-4 py-3 max-w-[90vw]">
        {toast} <strong className="ml-1 underline">Voir</strong>
      </button>}
    </div>
    <dialog ref={panel} aria-labelledby="saved-title" className="pj-saved-panel"
      onClick={e => { if (e.target === e.currentTarget) panel.current?.close(); }}>
      <div className="flex flex-col h-full bg-page text-text">
        <div className="p-5 border-b border-line">
          <div className="flex items-center justify-between gap-2">
            <h2 id="saved-title" className="display text-3xl">Mes favoris <span className="text-muted">({count})</span></h2>
            <button type="button" aria-label="Fermer les favoris" className="rounded-full bg-panel-2 w-11 h-11 shrink-0 text-2xl" onClick={() => panel.current?.close()}>×</button>
          </div>
          <p className="text-sm text-muted mt-2">{count > 1 ? "Coche deux ou trois modèles pour les comparer." : "Tes favoris restent dans ce navigateur."}</p>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          {!count && <p className="text-muted text-center my-12 px-4">Appuie sur le cœur d’un téléphone pour le retrouver ici.</p>}
          <ul className="grid gap-3">
            {items.map(([id, name]) => {
              const checked = selected.includes(id);
              return <li key={id} className="flex items-center gap-2 border border-line rounded-2xl bg-panel px-2 py-3">
                {count > 1 && <label className="grid place-items-center w-8 h-14 shrink-0 cursor-pointer">
                  <input type="checkbox" className="size-5 accent-[var(--pj-violet)] disabled:opacity-40"
                    aria-label={`Comparer ${name}`} checked={checked} disabled={!checked && selected.length >= MAX}
                    onChange={() => setSelection(checked ? selected.filter(x => x !== id) : [...selected,id])} />
                </label>}
                <Link prefetch={false} href={`/telephone/${id}`} onClick={() => panel.current?.close()} className="flex flex-1 items-center gap-3 min-w-0">
                  {images?.[id] && <PhoneVisual visual={images[id]} alt={name} className="w-14 h-20 rounded-xl shrink-0" stage bare eager />}
                  <span className="text-sm font-bold break-words min-w-0">{name}<span className="block text-xs text-muted font-normal mt-1">Voir la fiche <IconNext /></span></span>
                </Link>
                <Favorite compact id={id} name={name}/>
              </li>;
            })}
          </ul>
        </div>
        <div className="grid gap-2 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {count > MAX && <p className="text-sm text-muted text-center">Les trois derniers ajouts sont présélectionnés. Décoche un modèle pour en choisir un autre.</p>}
          {count > 1 && (selected.length >= 2
            ? <Link href={`/comparer?ids=${selected.join(",")}`} prefetch={false} onClick={() => panel.current?.close()} className="btn btn-primary min-h-[48px]">Comparer mes favoris ({selected.length})</Link>
            : <button disabled className="btn btn-ghost opacity-60 min-h-[48px]">Choisis au moins deux modèles</button>)}
          <Link href="/catalogue" onClick={() => panel.current?.close()} className={`btn min-h-[44px] ${count > 1 ? "btn-ghost" : "btn-primary"}`}>Parcourir le catalogue</Link>
        </div>
      </div>
    </dialog>
  </>;
}
