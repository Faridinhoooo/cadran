"use client";
// Suivi de prix sans compte : les suivis vivent dans le stockage local du navigateur (aucune donnée envoyée).
// La page /suivis compare chaque seuil au meilleur prix actuel, téléchargé en entier depuis /api/prix.

import Link from "next/link";
import { useEffect, useState } from "react";

export interface Watch {
  configId: string;
  modelId: string;
  name: string;
  storage: string;
  storageGb: number;
  /** Prix cible en euros. */
  target: number;
  /** Prix au moment où le suivi a été créé. */
  startPrice: number | null;
  createdAt: string;
}

const KEY = "pickjust-suivis";
const EVT = "pickjust-suivis-change";

export function readWatches(): Watch[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeWatches(list: Watch[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export function useWatches(): Watch[] | null {
  const [list, setList] = useState<Watch[] | null>(null);
  useEffect(() => {
    const sync = () => setList(readWatches());
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return list;
}

export function Bell({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden className={`inline-block shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

const fmt = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} €`;

/** Bloc de la fiche : créer, afficher ou retirer le suivi de la capacité sélectionnée. */
export function PriceWatchButton({ configId, modelId, name, storage, storageGb, current }: { configId: string; modelId: string; name: string; storage: string; storageGb: number; current: number | null }) {
  const list = useWatches();
  const w = list?.find((x) => x.configId === configId) ?? null;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current ? String(Math.floor(current * 0.95)) : "");
  if (list === null) return null;

  if (w) {
    const reached = current !== null && current <= w.target;
    return (
      <div className={`rounded-2xl border p-4 text-sm ${reached ? "border-ok bg-ok/10" : "border-line bg-panel"}`} role="status">
        <p className="font-semibold">
          {reached ? `Ton prix cible est atteint : ${fmt(current!)} (cible ${fmt(w.target)})` : `Prix suivi : on te le signale ici dès qu'il passe sous ${fmt(w.target)}`}
        </p>
        <p className="text-muted mt-1">
          Suivi enregistré dans ce navigateur uniquement. <Link href="/suivis" className="underline">Voir tous mes suivis</Link>
          {" · "}
          <button type="button" className="underline" onClick={() => writeWatches(readWatches().filter((x) => x.configId !== configId))}>Ne plus suivre</button>
        </p>
      </div>
    );
  }

  if (!open)
    return (
      <button type="button" className="btn btn-ghost min-h-[44px] text-sm" onClick={() => setOpen(true)}>
        <Bell className="mr-1.5" />Suivre le prix
      </button>
    );

  const n = Number(value.replace(",", "."));
  const valid = Number.isFinite(n) && n > 0 && n < 10000;
  return (
    <form
      className="rounded-2xl border border-line bg-panel p-4 text-sm flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        writeWatches([...readWatches().filter((x) => x.configId !== configId), { configId, modelId, name, storage, storageGb, target: Math.round(n * 100) / 100, startPrice: current, createdAt: new Date().toISOString() }]);
        setOpen(false);
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-semibold">Préviens-moi sous</span>
        <span className="flex items-center gap-1">
          <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="w-28 rounded-xl border border-line bg-page px-3 py-2 tabular-nums" aria-describedby="watch-help" autoFocus />
          <span>€</span>
        </span>
      </label>
      <button type="submit" className="btn btn-primary min-h-[44px]" disabled={!valid}>Suivre</button>
      <button type="button" className="underline text-muted min-h-[44px]" onClick={() => setOpen(false)}>Annuler</button>
      <p id="watch-help" className="basis-full text-xs text-muted">
        {name} {storage}{current ? `, ${fmt(current)} aujourd'hui` : ""}. Sans compte ni e-mail : le suivi reste dans ce navigateur
        et l&apos;alerte s&apos;affiche quand tu reviens sur PickJust.
      </p>
    </form>
  );
}

/** Pastille du menu : nombre de suivis, visible seulement s'il y en a. */
export function WatchCount() {
  const list = useWatches();
  if (!list?.length) return null;
  return (
    <Link href="/suivis" className="inline-flex items-center px-2 sm:px-3 py-2 rounded-full text-muted hover:text-text hover:bg-panel" aria-label={`Mes suivis de prix (${list.length})`}>
      <Bell /><span className="ml-1 tabular-nums text-xs font-bold">{list.length}</span>
    </Link>
  );
}
