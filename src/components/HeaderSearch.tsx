"use client";

// Recherche de modèle dans l'en-tête (ordinateur). La liste des modèles est chargée une fois, au premier focus ;
// la saisie ne quitte jamais le navigateur. Entrée sans suggestion choisie : page catalogue filtrée.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { searchModels, type Searchable } from "@/lib/search";
import type { BrandAliasInfo } from "@/lib/text";

type Item = Searchable & { release_date: string | null };
let cache: Promise<{ models: Item[]; brands: BrandAliasInfo[] }> | null = null;
const load = () => (cache ??= fetch("/api/modeles").then((r) => r.json()).catch(() => { cache = null; return { models: [], brands: [] }; }));

const MAX = 6;

export function HeaderSearch() {
  const router = useRouter();
  const [data, setData] = useState<{ models: Item[]; brands: BrandAliasInfo[] } | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const results = useMemo(() => {
    if (!data || q.trim().length < 2) return [];
    // Les plus récents d'abord, puis le nom le plus court : « Galaxy S25 » avant « Galaxy S25 FE ».
    const year = (d: string | null) => (d ?? "").slice(0, 4);
    return searchModels(data.models, q, data.brands)
      .sort((a, b) => year(b.release_date).localeCompare(year(a.release_date)) || a.name.length - b.name.length)
      .slice(0, MAX);
  }, [data, q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    // Raccourci « / » : focus sur la recherche, sauf pendant une saisie ailleurs.
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, []);

  const go = (href: string) => { setOpen(false); setQ(""); input.current?.blur(); router.push(href); };

  return (
    <div ref={box} className="relative hidden lg:block w-72 xl:w-80" role="search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && results[active]) go(`/telephone/${results[active].id}`);
          else if (q.trim()) go(`/catalogue?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <label className="sr-only" htmlFor={`${listId}-input`}>Rechercher un modèle</label>
        <span aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        </span>
        <input
          ref={input}
          id={`${listId}-input`}
          type="search"
          autoComplete="off"
          placeholder="Rechercher un modèle"
          value={q}
          onFocus={() => { setOpen(true); if (!data) load().then(setData); }}
          onChange={(e) => { setQ(e.target.value); setActive(-1); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, -1)); }
            else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
          }}
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className="w-full h-10 rounded-full bg-panel border border-line pl-10 pr-9 text-sm placeholder:text-muted focus:outline-none focus:border-text/40 [&::-webkit-search-cancel-button]:hidden"
        />
        <kbd aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted border border-line rounded-md px-1.5 leading-5">/</kbd>
      </form>

      {open && q.trim().length >= 2 && (
        <div className="absolute right-0 left-0 top-12 rounded-2xl border border-line bg-page shadow-2xl overflow-hidden z-50">
          {!data ? (
            <p className="px-4 py-3 text-sm text-muted">Chargement…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">Aucun modèle pour « {q.trim()} »</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Modèles trouvés" className="py-1.5">
              {results.map((m, i) => (
                <li key={m.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(`/telephone/${m.id}`)}
                    className={`w-full text-left px-4 py-2 flex items-baseline justify-between gap-3 ${i === active ? "bg-panel" : ""}`}
                  >
                    <span className="font-semibold text-sm truncate">{m.name}</span>
                    <span className="text-xs text-muted shrink-0">{m.brand_name}{m.release_date ? ` · ${m.release_date.slice(0, 4)}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data && (
            <button type="button" onClick={() => go(`/catalogue?q=${encodeURIComponent(q.trim())}`)}
              className="w-full text-left px-4 py-2.5 text-sm border-t border-line text-muted hover:text-red">
              Tous les résultats dans le catalogue →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
