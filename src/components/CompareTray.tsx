"use client";

import { IconCheck, IconPlus } from "@/components/Icons";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PhoneVisual } from "@/components/PhoneVisual";
import type { Visual } from "@/lib/visual";

const KEY = "cadran-comparer";
const META = "cadran-comparer-meta";
const EVT = "cadran-comparer-change";
const MAX = 3;

type Meta = Record<string, { name: string; visual?: Visual }>;

function readIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}
function readMeta(): Meta {
  try {
    return JSON.parse(localStorage.getItem(META) ?? "{}");
  } catch {
    return {};
  }
}
function write(ids: string[], meta?: Meta) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
    if (meta) localStorage.setItem(META, JSON.stringify(meta));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

function useSelection() {
  const [state, setState] = useState<{ ids: string[]; meta: Meta }>({ ids: [], meta: {} });
  useEffect(() => {
    const sync = () => setState({ ids: readIds(), meta: readMeta() });
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return state;
}

function toggle(id: string, name: string, visual?: Visual) {
  const ids = readIds();
  const meta = readMeta();
  if (ids.includes(id)) return write(ids.filter((x) => x !== id));
  if (ids.length >= MAX) return;
  meta[id] = { name, visual };
  write([...ids, id], meta);
}

const GULP = "cadran-comparer-gulp";
/** Téléphones en vol vers la barre : leur vignette y reste cachée jusqu'à l'arrivée. */
const flying = new Set<string>();

/**
 * Animation d'ajout : une copie de la vignette du téléphone ([data-fly] de la carte) est « aspirée » par la barre VS :
 * elle se soulève, s'étire en filant vers la barre, rétrécit jusqu'à disparaître, puis la barre « avale » (événement GULP).
 */
function suck(src: HTMLElement | null | undefined, id: string) {
  let finished = false;
  const done = () => { if (finished) return; finished = true; flying.delete(id); window.dispatchEvent(new CustomEvent(GULP, { detail: id })); };
  if (!src) return done();
  flying.add(id);
  const from = src.getBoundingClientRect();
  const clone = src.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, { position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    margin: "0", zIndex: "60", pointerEvents: "none", borderRadius: "14px", overflow: "hidden", transformOrigin: "50% 50%",
    boxShadow: "0 24px 50px -12px rgba(0,0,0,.6)", willChange: "transform, opacity" });
  document.body.appendChild(clone);
  // Deux images plus tard, la barre est affichée (ou dépliée) : on vise le « VS ».
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const t = (document.getElementById(`compare-slot-${id}`) ?? document.getElementById("compare-tray-vs"))?.getBoundingClientRect();
    const tx = t ? t.left + t.width / 2 : window.innerWidth - 60, ty = t ? t.top + t.height / 2 : window.innerHeight - 40;
    const dx = tx - (from.left + from.width / 2), dy = ty - (from.top + from.height / 2);
    const anim = clone.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1, offset: 0 },
      { transform: "translate(0,-16px) scale(1.08)", opacity: 1, offset: 0.18 },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 30}px) scale(.62, .8) rotate(-8deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) scale(.22, .32) rotate(6deg)`, opacity: 0.9, offset: 0.82 },
      { transform: `translate(${dx}px, ${dy}px) scale(.04)`, opacity: 0, offset: 1 },
    ], { duration: 850, easing: "cubic-bezier(.45,0,.8,.35)" });
    const end = () => { clone.remove(); done(); };
    setTimeout(end, 1600); // filet de sécurité si l'onglet est en arrière-plan
    anim.onfinish = end;
    anim.oncancel = end;
  }));
}

/**
 * Bouton d'ajout au comparateur. `round` : pastille « + » posée sur les cartes du catalogue (devient ✓ une fois ajouté).
 */
export function CompareToggle({ id, name, visual, className, round = false }: { id: string; name: string; visual?: Visual; className?: string; round?: boolean }) {
  const { ids } = useSelection();
  const on = ids.includes(id);
  const full = !on && ids.length >= MAX;
  const [pop, setPop] = useState(0);
  const click = (e: React.MouseEvent<HTMLButtonElement>) => {
    const src = e.currentTarget.closest("li, article, section")?.querySelector<HTMLElement>("[data-fly]");
    if (!on && !full) suck(src, id); // marque le téléphone « en vol » avant que la barre ne l'affiche
    toggle(id, name, visual);
    setPop((n) => n + 1);
  };
  if (round) {
    return (
      <button
        type="button"
        aria-pressed={on}
        disabled={full}
        onClick={click}
        title={on ? "Retirer du comparateur" : full ? "Comparateur plein (3 au maximum)" : "Ajouter au comparateur"}
        className={`${className ?? ""} grid place-items-center w-9 h-9 rounded-full text-lg font-bold leading-none shadow-md transition-colors disabled:opacity-30 ${on ? "bg-[#aa01ff] text-white" : "bg-text text-page hover:bg-[#aa01ff] hover:text-white"}`}
      >
        <span key={pop} aria-hidden className={`pj-round-ico${pop ? " pj-pop" : ""}`}>{on ? <IconCheck /> : <IconPlus />}</span>
        <span className="sr-only">{on ? "Retirer du comparateur : " : "Ajouter au comparateur : "}{name}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={full}
      onClick={click}
      className={`${className ?? "text-sm font-semibold px-4 py-2 min-h-[44px] border rounded-full"} ${on ? "border-[#aa01ff] text-text bg-[#aa01ff]/15" : "border-line text-muted hover:text-text"} disabled:opacity-40`}
    >
      {on ? <><IconCheck /> Dans le comparateur</> : full ? "Comparateur plein (3)" : "+ Comparer"}
      <span className="sr-only"> {name}</span>
    </button>
  );
}

/** Barre flottante « VS | N éléments sélectionnés » : s'anime à chaque ajout, se déplie sur la liste. */
export function CompareTray() {
  const { ids, meta } = useSelection();
  const [open, setOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const prev = useRef(ids.length);
  // Un téléphone ajouté n'apparaît dans la barre qu'à l'arrivée de son image aspirée (GULP) ; retrait : simple rebond.
  const [landed, setLanded] = useState<string | null>(null);
  useEffect(() => {
    if (ids.length < prev.current) setBump((n) => n + 1);
    prev.current = ids.length;
  }, [ids.length]);
  useEffect(() => {
    const g = (e: Event) => {
      setLanded((e as CustomEvent<string>).detail);
      setBump((n) => n + 1);
    };
    window.addEventListener(GULP, g);
    return () => window.removeEventListener(GULP, g);
  }, []);
  if (!ids.length) return null;
  const label = `${ids.length} élément${ids.length > 1 ? "s" : ""} sélectionné${ids.length > 1 ? "s" : ""}`;
  return (
    <div className="fixed z-40 bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:w-[340px]">
      <div id="compare-tray" key={bump} className={`rounded-3xl border border-line bg-panel/95 backdrop-blur-xl shadow-[0_20px_50px_-15px_rgba(0,0,0,0.6)] overflow-hidden ${bump ? "pj-gulp" : ""}`}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className="w-full flex items-center gap-3 px-4 py-3 min-h-[52px] bg-white text-black">
          <span id="compare-tray-vs" className="display text-lg leading-none">VS</span>
          <span className="w-px self-stretch bg-black/15" aria-hidden />
          <span className="flex items-center -space-x-2" aria-hidden>
            {ids.map((id) => (
              <span key={id} id={`compare-slot-${id}`}
                className={`w-7 h-9 rounded-md overflow-hidden bg-white ring-1 ring-black/10 shadow ${flying.has(id) ? "opacity-0" : landed === id ? "pj-land" : ""}`}>
                {meta[id]?.visual && <PhoneVisual visual={meta[id].visual!} alt="" caption={false} stage bare className="w-full h-full" />}
              </span>
            ))}
          </span>
          <span className="font-bold text-sm flex-1 text-left leading-tight">{label}</span>
          <span aria-hidden className={`transition-transform ${open ? "" : "rotate-180"}`}>⌄</span>
        </button>
        {open && (
          <div className="p-3 grid gap-2">
            <ul className="grid gap-1">
              {ids.map((id) => (
                <li key={id} className="flex items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-panel-2">
                  <span className="w-8 h-11 shrink-0 rounded-lg overflow-hidden bg-panel-2">
                    {meta[id]?.visual && <PhoneVisual visual={meta[id].visual!} alt="" caption={false} stage bare className="w-full h-full" />}
                  </span>
                  <Link href={`/telephone/${id}`} className="flex-1 min-w-0 truncate text-sm font-semibold hover:underline">{meta[id]?.name ?? id}</Link>
                  <button type="button" onClick={() => write(ids.filter((x) => x !== id))} className="w-8 h-8 grid place-items-center rounded-full text-muted hover:text-text hover:bg-panel-2" aria-label={`Retirer ${meta[id]?.name ?? id}`}>✕</button>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2 pt-1">
              {ids.length >= 2 ? (
                <Link href={`/comparer?ids=${ids.join(",")}`} className="btn btn-primary min-h-[44px] text-sm flex-1 justify-center">Comparer</Link>
              ) : (
                <p className="text-sm text-muted flex-1 px-1">Ajoute un 2ᵉ téléphone avec « + »</p>
              )}
              <button type="button" onClick={() => write([])} className="text-sm text-muted underline px-2 min-h-[44px]">Vider</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
