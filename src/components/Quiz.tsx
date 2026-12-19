"use client";

import { IconBack, IconCheck, IconCross } from "@/components/Icons";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { localCount } from "./LocalStats";
import type { Answers, Condition, Priority, RangeChoice, SizePref, Usage, UseCase } from "@/lib/engine";
import { PREMIUM_AUTO_FROM } from "@/lib/weights";
import { toParams } from "@/lib/answers";
import { SIZE_HELP } from "@/lib/size";
import { budgetInput, parseBudget } from "@/lib/money";

const KEY = "pickjust-questionnaire-v4";
const ALL_CONDITIONS: Condition[] = ["neuf", "reconditionne", "occasion"];

const INTENSITY: { id: Usage; label: string; help: string }[] = [
  { id: "leger", label: "Léger", help: "Appels, messages, un peu de réseaux sociaux. Moins de 3 h d'écran par jour." },
  { id: "moyen", label: "Régulier", help: "Réseaux sociaux, vidéos, photos et GPS tous les jours. 3 à 5 h d'écran par jour." },
  { id: "intensif", label: "Intensif", help: "Jeux, longues vidéos, partage de connexion… Plus de 5 h d'écran par jour." },
];

const CONDITIONS: { id: Condition; label: string; help: string }[] = [
  { id: "neuf", label: "Neuf", help: "Jamais utilisé, avec la garantie légale de 2 ans." },
  { id: "reconditionne", label: "Reconditionné par un professionnel", help: "Testé et remis en état par une entreprise, avec une garantie." },
  { id: "occasion", label: "Occasion entre particuliers", help: "Souvent moins cher, sans garantie professionnelle." },
];

const USES: { id: UseCase; label: string }[] = [
  { id: "photo", label: "Prendre des photos" },
  { id: "video", label: "Filmer" },
  { id: "jeux", label: "Jouer" },
  { id: "media", label: "Vidéos et réseaux sociaux" },
  { id: "travail", label: "Travailler" },
  { id: "appels", label: "Surtout appels et messages" },
];

const PRIORITIES: { id: Priority; label: string; help?: string }[] = [
  { id: "autonomie", label: "Une batterie qui tient" },
  { id: "fluidite", label: "Un téléphone fluide" },
  { id: "photo", label: "Un bon appareil photo", help: "Pour les photos en intérieur, les sujets en mouvement ou le zoom." },
  { id: "video", label: "Une bonne qualité vidéo", help: "Pour filmer en marchant, changer de zoom pendant un plan ou filmer en intérieur." },
  { id: "jeux", label: "Des performances en jeu", help: "Pour jouer plus confortablement, surtout sur les jeux exigeants." },
  { id: "ecran", label: "La qualité d'écran" },
  { id: "longevite", label: "Le garder longtemps" },
  { id: "resistance", label: "Résistant aux chutes et à l'eau" },
  { id: "prix", label: "Le prix le plus bas" },
];

const SIZES: { id: SizePref | null; label: string; help: string }[] = [
  { id: "compact", label: "Compact", help: SIZE_HELP.compact },
  { id: "standard", label: "Standard", help: SIZE_HELP.standard },
  { id: "grand", label: "Grand écran", help: SIZE_HELP.grand },
  { id: "pliable", label: "Pliable", help: SIZE_HELP.pliable },
  { id: null, label: "Sans préférence", help: "La taille ne compte pas pour moi." },
];
const SIZE_LABEL: Record<SizePref, string> = { compact: "compact", standard: "standard", grand: "grand écran", pliable: "pliable" };

type OsKey = Answers["os"];
const OS: { id: OsKey; label: string; help: string }[] = [
  { id: "ios", label: "iPhone", help: "Seuls les iPhone seront proposés." },
  { id: "android", label: "Android", help: "Seuls les téléphones Android seront proposés." },
  { id: "any", label: "Peu importe", help: "La comparaison reste ouverte." },
];

const STEPS = ["intensite", "etat", "usages", "priorites", "taille", "os", "exigences"] as const;
type Step = (typeof STEPS)[number];
const TITLES: Record<Step, string> = {
  intensite: "Comment utilises-tu ton téléphone ?",
  etat: "Neuf ou reconditionné ?",
  usages: "Tu t'en sers surtout pour…",
  priorites: "Tes priorités",
  taille: "Quel format préfères-tu ?",
  os: "iPhone ou Android ?",
  exigences: "Des exigences indispensables ?",
};
const HINTS: Record<Step, string> = {
  intensite: "Ça nous aide à viser la bonne puissance et la bonne batterie.",
  etat: "Plusieurs réponses possibles.",
  usages: "Coche ce qui te correspond. Tu peux aussi passer cette question.",
  priorites: "Touche-les dans l'ordre d'importance, 3 maximum. Touche à nouveau pour retirer.",
  taille: "On mettra en avant les téléphones de ce format. Si tu ne veux que ce format, tu pourras l'exiger à la dernière question.",
  os: "Choisis ton système ou compare les deux avec « Peu importe ».",
  exigences: "Coche ce qui est indispensable pour toi. On te proposera uniquement les modèles qui répondent à ces critères.",
};
const KIND: Record<Step, string> = {
  intensite: "Un seul choix", etat: "Plusieurs choix", usages: "Plusieurs choix", priorites: "Classement · 3 maximum",
  taille: "Un seul choix", os: "Un seul choix", exigences: "Plusieurs choix",
};

interface State {
  budget: number;
  usage: Usage | null;
  conditions: Condition[];
  anyCondition: boolean;
  usages: UseCase[];
  priorities: Priority[];
  preferZoom?: boolean;
  preferOis?: boolean;
  size: SizePref | null;
  osKey: OsKey | null;
  need5g: boolean;
  minStorage: number | null;
  needWireless: boolean;
  needWater: boolean;
  esim: boolean;
  needDualSim: boolean;
  sizeStrict: boolean;
  noRequirement: boolean;
  /** Questions à choix unique déjà répondues (« Sans préférence » est une réponse). */
  answered: Step[];
  includeBrands: string[];
  excludeBrands: string[];
  /** Intention de gamme (null = automatique). */
  range: RangeChoice | null;
  step: number;
}

function restoreSystem(value: unknown): OsKey | null {
  if (value === "pref_ios") return "ios";
  if (value === "pref_android") return "android";
  return value === "ios" || value === "android" || value === "any" ? value : null;
}

function Tick({ on, text, round }: { on: boolean; text?: string; round?: boolean }) {
  return (
    <span className="tick" aria-hidden style={{ borderRadius: round ? "999px" : "6px" }}>
      {/* La marque reste dans le DOM pour apparaître et disparaître en douceur (voir .tick > span). */}
      <span>{on && text ? text : <IconCheck />}</span>
    </span>
  );
}

export function Quiz({ initial, brands, budgetRaw }: { initial: Partial<Answers> & { budget?: number }; brands: { id: string; name: string }[]; budgetRaw?: string }) {
  const router = useRouter();
  const fromResults = !!initial.conditions;
  const [s, setS] = useState<State>(() => {
    const req = !!(initial.need5g || initial.minStorage || initial.needWireless || initial.needWater || initial.esim || initial.needDualSim || initial.sizeStrict);
    return {
      budget: initial.budget ?? 0,
      usage: initial.usage ?? null,
      conditions: initial.conditions ?? [],
      anyCondition: initial.conditions?.length === 3,
      preferZoom: initial.preferZoom,
      preferOis: initial.preferOis,
      usages: initial.usages ?? [],
      priorities: initial.priorities?.filter((p) => p !== "une_main").slice(0, 3) ?? [],
      size: initial.size ?? (initial.priorities?.includes("une_main") ? "compact" : null),
      osKey: fromResults ? restoreSystem(initial.os) : null,
      need5g: !!initial.need5g,
      minStorage: initial.minStorage ?? null,
      needWireless: !!initial.needWireless,
      needWater: !!initial.needWater,
      esim: !!initial.esim,
      needDualSim: !!initial.needDualSim,
      sizeStrict: !!initial.sizeStrict,
      noRequirement: fromResults && !req,
      answered: fromResults ? (["intensite", "taille", "os"] as Step[]).filter((x) => x !== "intensite" || !!initial.usage) : [],
      includeBrands: initial.includeBrands ?? [],
      excludeBrands: initial.excludeBrands ?? [],
      range: initial.range ?? null,
      step: 0,
    };
  });
  const [budgetText, setBudgetText] = useState(() => budgetRaw ?? budgetInput(initial.budget ?? 0));
  const budgetCheck = parseBudget(budgetText);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(s.step);
  const loaded = useRef(false);

  // Reprise de la saisie (retour arrière, rechargement) sans écraser un budget fourni dans l'URL.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as State | null;
      if (saved && !fromResults) {
        setS((cur) => ({ ...saved, osKey: restoreSystem(saved.osKey), budget: initial.budget ?? saved.budget, step: cur.step }));
        if (!initial.budget && saved.budget) setBudgetText(budgetInput(saved.budget));
      }
    } catch {}
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(s));
    } catch {}
  }, [s]);

  const step = Math.min(s.step, STEPS.length - 1);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    setError("");
    // Safari peut garder le focus sur le même titre et la position de la question précédente.
    heading.current?.focus({ preventScroll: true });
    const reset = () => window.scrollTo({ top: 0, behavior: "instant" });
    reset();
    // Recaler après la mise en page et la fermeture éventuelle du clavier iOS.
    const frame = requestAnimationFrame(reset);
    const viewport = window.visualViewport;
    const stop = () => viewport?.removeEventListener("resize", reset);
    viewport?.addEventListener("resize", reset);
    const timer = window.setTimeout(stop, 450);
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      stop();
      window.removeEventListener("touchstart", stop);
    };
  }, [step]);

  /** Mise à jour fonctionnelle : deux appuis rapprochés ne s'écrasent jamais. */
  const set = (patch: Partial<State> | ((cur: State) => Partial<State>)) => {
    setError("");
    setS((cur) => ({ ...cur, ...(typeof patch === "function" ? patch(cur) : patch) }));
  };
  /** Choix unique : un appui suffit, on passe à la question suivante (jamais d'envoi automatique). */
  const pick = (patch: Partial<State>) => {
    setError("");
    const from = step;
    setS((cur) => ({ ...cur, ...patch, answered: [...new Set([...cur.answered, current])] }));
    // Comme sur apple.com : on laisse voir la sélection un court instant avant de passer à la suite.
    window.setTimeout(() => setS((cur) => (cur.step === from && from < STEPS.length - 1 ? { ...cur, step: from + 1 } : cur)), 280);
  };

  const hasRequirement = s.need5g || !!s.minStorage || s.needWireless || s.needWater || s.esim || s.needDualSim || (s.sizeStrict && !!s.size);
  const answeredOk: Record<Step, boolean> = {
    intensite: !!s.usage,
    etat: s.conditions.length > 0,
    usages: true,
    priorites: s.priorities.length > 0,
    taille: s.answered.includes("taille"),
    os: !!s.osKey,
    exigences: hasRequirement || s.noRequirement,
  };
  const MISSING: Record<Step, string> = {
    intensite: "Choisis une intensité pour continuer.",
    etat: "Choisis au moins un état, ou « Peu importe ».",
    usages: "",
    priorites: "Choisis au moins une priorité.",
    taille: "Choisis un format, ou « Sans préférence ».",
    os: "Choisis une réponse pour continuer.",
    exigences: "Coche au moins une exigence, ou « Aucune ».",
  };

  function toggleCondition(c: Condition) {
    set((cur) => {
      const base = cur.anyCondition ? [] : cur.conditions;
      return { conditions: base.includes(c) ? base.filter((x) => x !== c) : [...base, c], anyCondition: false };
    });
  }
  function togglePriority(p: Priority) {
    if (!s.priorities.includes(p) && s.priorities.length >= 3) return setError("3 priorités maximum : retire-en une pour en choisir une autre.");
    set((cur) => ({
      priorities: cur.priorities.includes(p) ? cur.priorities.filter((x) => x !== p) : cur.priorities.length >= 3 ? cur.priorities : [...cur.priorities, p],
    }));
  }
  /** Exigences : « Aucune » est exclusive ; cocher une exigence décoche « Aucune ». */
  function requirement(patch: Partial<State> | ((cur: State) => Partial<State>)) {
    set((cur) => ({ ...(typeof patch === "function" ? patch(cur) : patch), noRequirement: false }));
  }

  function submit() {
    if (!budgetCheck.ok) return;
    const osKey = s.osKey ?? "any";
    const answers: Answers = {
      budget: budgetCheck.value,
      conditions: s.conditions.length ? s.conditions : ALL_CONDITIONS,
      priorities: s.priorities.length ? s.priorities : ["prix"],
      os: osKey,
      usage: s.usage,
      preferZoom: s.preferZoom,
      preferOis: s.preferOis,
      usages: s.usages,
      size: s.size,
      sizeStrict: s.sizeStrict && !!s.size,
      need5g: s.need5g,
      minStorage: s.minStorage,
      needWireless: s.needWireless,
      needWater: s.needWater,
      esim: s.esim,
      needDualSim: s.needDualSim,
      includeBrands: s.includeBrands,
      excludeBrands: s.excludeBrands,
      range: s.range,
      // Réponses venues des résultats que le questionnaire ne repose pas : conservées telles quelles.
      keepYears: initial.keepYears ?? null,
      forWho: initial.forWho ?? null,
    };
    if (process.env.NODE_ENV === "development") localCount({ kind: "quiz", budget: answers.budget, brands: answers.includeBrands ?? [] });
    router.push(`/resultats?${toParams(answers).toString()}`);
  }

  function next() {
    if (!answeredOk[current]) return setError(MISSING[current]);
    if (!budgetCheck.ok) return;
    if (isLast) submit();
    else set({ step: step + 1 });
  }

  const card = "choice cut-sm";
  const Help = ({ text }: { text: string }) => <span className="block text-muted text-sm mt-0.5">{text}</span>;

  return (
    <div className="pj-quiz mx-auto max-w-3xl px-4 sm:px-6 py-8">
      <div className="pj-quiz-top flex flex-wrap items-center gap-3 justify-between mb-4">
        <p className="text-sm font-medium text-muted">
          Question {step + 1} sur {STEPS.length} <span className="font-semibold normal-case tracking-normal">· {KIND[current]}</span>
        </p>
        <label className="pj-quiz-budget flex items-center gap-2 text-sm">
          <span className="text-muted">Budget<span className="pj-long"> maximum</span></span>
          <span className="relative">
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={budgetText}
              onChange={(e) => {
                setBudgetText(e.target.value);
                const p = parseBudget(e.target.value);
                set({ budget: p.ok ? p.value : 0 });
              }}
              className="w-32 bg-page border border-line rounded-xl px-3 py-2 pr-7 font-bold tabular-nums"
              aria-label="Budget maximum en euros"
              aria-invalid={!budgetCheck.ok}
              aria-describedby="budget-erreur"
            />
            <span aria-hidden className="absolute right-2.5 top-1/2 -translate-y-1/2 font-bold">€</span>
          </span>
        </label>
        <label className="pj-quiz-range flex items-center gap-2 text-sm w-full sm:w-auto order-last sm:order-none">
          <span className="text-muted shrink-0">Gamme</span>
          <select
            value={s.range ?? ""}
            onChange={(e) => set({ range: (e.target.value || null) as RangeChoice | null })}
            className="bg-page border border-line rounded-xl px-3 py-2 font-semibold min-w-0 flex-1 sm:flex-none sm:max-w-[15rem] min-h-[44px]"
            aria-describedby="gamme-aide"
          >
            <option value="">{s.budget >= PREMIUM_AUTO_FROM ? "Automatique · haut de gamme" : "Automatique"}</option>
            <option value="meilleur">Le meilleur dans mon budget</option>
            <option value="haut">Haut de gamme uniquement</option>
            <option value="eco">Économiser au maximum</option>
          </select>
          <span id="gamme-aide" className="sr-only">Automatique : haut de gamme privilégié à partir de {PREMIUM_AUTO_FROM} euros, sauf si le prix est ta priorité.</span>
        </label>
      </div>

      <div className="pj-quiz-bar h-2 bg-panel-2 rounded-full mb-8 overflow-hidden" aria-hidden>
        <div className="pj-progress h-full transition-all duration-300" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>

      <div key={current} className="pj-step">
      <h1 ref={heading} tabIndex={-1} className="display text-3xl sm:text-5xl mb-2 outline-none">
        {TITLES[current]}
      </h1>
      <p className="pj-quiz-hint text-muted mb-6">{HINTS[current]}</p>

      {current === "intensite" && (
        <div className="grid gap-3" role="radiogroup" aria-label="Intensité d'utilisation">
          {INTENSITY.map((u) => (
            <button key={u.id} type="button" role="radio" className={card} aria-checked={s.usage === u.id} onClick={() => pick({ usage: u.id })}>
              <Tick on={s.usage === u.id} text="●" round />
              <span><span className="block text-lg font-bold">{u.label}</span><Help text={u.help} /></span>
            </button>
          ))}
        </div>
      )}

      {current === "etat" && (
        <div className="grid gap-3" role="group" aria-label="État d'achat">
          {CONDITIONS.map((c) => {
            const on = !s.anyCondition && s.conditions.includes(c.id);
            return (
              <button key={c.id} type="button" className={card} aria-pressed={on} onClick={() => toggleCondition(c.id)}>
                <Tick on={on} />
                <span><span className="block text-lg font-bold">{c.label}</span><Help text={c.help} /></span>
              </button>
            );
          })}
          <button type="button" className={card} aria-pressed={s.anyCondition}
            onClick={() => set(s.anyCondition ? { anyCondition: false, conditions: [] } : { anyCondition: true, conditions: ALL_CONDITIONS })}>
            <Tick on={s.anyCondition} />
            <span><span className="block text-lg font-bold">Peu importe</span><Help text="Neuf, reconditionné et occasion comparés côte à côte." /></span>
          </button>
        </div>
      )}

      {current === "usages" && (
        <div className="pj-quiz-duo grid sm:grid-cols-2 gap-3" role="group" aria-label="Usages">
          {USES.map((u) => {
            const on = s.usages.includes(u.id);
            return (
              <button key={u.id} type="button" className={card} aria-pressed={on}
                onClick={() => set((cur) => ({ usages: cur.usages.includes(u.id) ? cur.usages.filter((x) => x !== u.id) : [...cur.usages, u.id] }))}>
                <Tick on={on} />
                <span className="block text-lg font-bold">{u.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {current === "priorites" && (
        <div className="pj-quiz-duo grid sm:grid-cols-2 gap-3" role="group" aria-label="Priorités par ordre d'importance">
          {PRIORITIES.map((p) => {
            const rank = s.priorities.indexOf(p.id);
            const on = rank >= 0;
            return (
              <button key={p.id} type="button" className={card} aria-pressed={on} onClick={() => togglePriority(p.id)}
                aria-label={on ? `${p.label}, priorité ${rank + 1}` : p.label}>
                <Tick on={on} text={String(rank + 1)} round />
                <span className="min-w-0 break-words">
                  <span className="block text-lg font-bold">{p.label}</span>
                  {p.help && <Help text={p.help} />}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {current === "priorites" && (s.priorities.includes("photo") || s.priorities.includes("video")) && (
        <fieldset className="mt-4 rounded-2xl border border-line px-4 py-2 text-sm">
          <legend className="px-2 font-semibold">Affiner mon choix · facultatif</legend>
          {s.priorities.includes("photo") && <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" checked={!!s.preferZoom} onChange={e => set({ preferZoom: e.target.checked })} />
            Photo · privilégier le zoom optique pour les sujets éloignés
          </label>}
          {s.priorities.includes("video") && <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" checked={!!s.preferOis} onChange={e => set({ preferOis: e.target.checked })} />
            Vidéo · privilégier la stabilisation optique pour filmer à main levée
          </label>}
        </fieldset>
      )}

      {current === "taille" && (
        <div className="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Format">
          {SIZES.map((z) => {
            const on = s.answered.includes("taille") && s.size === z.id;
            return (
              <button key={String(z.id)} type="button" role="radio" className={card} aria-checked={on}
                onClick={() => pick({ size: z.id, sizeStrict: z.id ? s.sizeStrict : false })}>
                <Tick on={on} text="●" round />
                <span><span className="block text-lg font-bold">{z.label}</span><Help text={z.help} /></span>
              </button>
            );
          })}
        </div>
      )}

      {current === "os" && (
        <div className="grid gap-3" role="radiogroup" aria-label="Système">
          {OS.map((o) => (
            <button key={o.id} type="button" role="radio" className={card} aria-checked={s.osKey === o.id} onClick={() => pick({ osKey: o.id })}>
              <Tick on={s.osKey === o.id} text="●" round />
              <span><span className="block text-lg font-bold">{o.label}</span><Help text={o.help} /></span>
            </button>
          ))}
        </div>
      )}

      {current === "exigences" && (
        <div className="grid gap-3" role="group" aria-label="Exigences indispensables">
          <button type="button" className={card} aria-pressed={s.need5g} onClick={() => requirement((cur) => ({ need5g: !cur.need5g }))}>
            <Tick on={s.need5g} />
            <span><span className="block text-lg font-bold">5G</span><Help text="Seuls les modèles dont la 5G est confirmée." /></span>
          </button>
          <div>
            <button type="button" className={`${card} w-full`} aria-pressed={!!s.minStorage} onClick={() => requirement((cur) => ({ minStorage: cur.minStorage ? null : 128 }))}>
              <Tick on={!!s.minStorage} />
              <span><span className="block text-lg font-bold">Stockage minimum</span><Help text="Les capacités inférieures sont écartées." /></span>
            </button>
            {!!s.minStorage && (
              <div className="flex flex-wrap gap-2 mt-2 pl-12" role="radiogroup" aria-label="Capacité minimum">
                {[128, 256, 512].map((gb) => (
                  <button key={gb} type="button" role="radio" aria-checked={s.minStorage === gb} onClick={() => requirement({ minStorage: gb })}
                    className={`px-4 py-2 rounded-full text-sm font-bold min-h-[44px] border ${s.minStorage === gb ? "bg-red border-red text-white" : "border-line"}`}>
                    {gb} Go
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className={card} aria-pressed={s.needWireless} onClick={() => requirement((cur) => ({ needWireless: !cur.needWireless }))}>
            <Tick on={s.needWireless} />
            <span><span className="block text-lg font-bold">Recharge sans fil</span></span>
          </button>
          <button type="button" className={card} aria-pressed={s.needWater} onClick={() => requirement((cur) => ({ needWater: !cur.needWater }))}>
            <Tick on={s.needWater} />
            <span><span className="block text-lg font-bold">Étanche</span><Help text="Résiste à l'immersion (IP67 ou IP68 annoncé)." /></span>
          </button>
          <button type="button" className={card} aria-pressed={s.needDualSim} onClick={() => requirement((cur) => ({ needDualSim: !cur.needDualSim }))}>
            <Tick on={s.needDualSim} />
            <span><span className="block text-lg font-bold">Double SIM</span><Help text="Deux lignes en même temps : deux SIM physiques, SIM + eSIM ou deux eSIM, compatibilité confirmée." /></span>
          </button>
          {s.size && (
            <button type="button" className={card} aria-pressed={s.sizeStrict} onClick={() => requirement((cur) => ({ sizeStrict: !cur.sizeStrict }))}>
              <Tick on={s.sizeStrict} />
              <span><span className="block text-lg font-bold">Format {SIZE_LABEL[s.size]}</span><Help text="Le format choisi à la question 5 devient indispensable." /></span>
            </button>
          )}
          <button type="button" className={card} aria-pressed={s.noRequirement}
            onClick={() => set(s.noRequirement ? { noRequirement: false } : { noRequirement: true, need5g: false, minStorage: null, needWireless: false, needWater: false, esim: false, needDualSim: false, sizeStrict: false })}>
            <Tick on={s.noRequirement} />
            <span><span className="block text-lg font-bold">Aucune</span><Help text="Aucun critère imposé en dehors du budget." /></span>
          </button>

          <details className="mt-3 bg-panel rounded-3xl">
            <summary className="cursor-pointer px-5 py-4 font-bold min-h-[52px] flex items-center">Marques (facultatif)</summary>
            <div className="px-5 pb-5">
              <p className="text-sm text-muted mb-3">Un clic : à inclure. Deux clics : à exclure. Trois : sans préférence. Xiaomi, REDMI et POCO sont des marques distinctes.</p>
              <div className="flex flex-wrap gap-2">
                {brands.map((b) => {
                  const inc = s.includeBrands.includes(b.id);
                  const exc = s.excludeBrands.includes(b.id);
                  return (
                    <button key={b.id} type="button"
                      className={`px-4 py-2 border rounded-full text-sm font-semibold min-h-[44px] ${inc ? "border-ok" : exc ? "border-red line-through" : "border-line"}`}
                      onClick={() => {
                        const i = s.includeBrands.filter((x) => x !== b.id);
                        const x = s.excludeBrands.filter((y) => y !== b.id);
                        if (!inc && !exc) set({ includeBrands: [...i, b.id], excludeBrands: x });
                        else if (inc) set({ includeBrands: i, excludeBrands: [...x, b.id] });
                        else set({ includeBrands: i, excludeBrands: x });
                      }}>
                      {inc ? <><IconCheck /> </> : exc ? <><IconCross /> </> : ""}{b.name}
                      <span className="sr-only">{inc ? " (incluse)" : exc ? " (exclue)" : ""}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </details>
        </div>
      )}

      </div>

      <p role="alert" className="text-sm text-warn mt-4 min-h-[1.25rem]">{error}</p>

      <div className="pj-quiz-actions flex flex-wrap gap-3 mt-4">
        {step > 0 && (
          <button type="button" className="btn btn-ghost" onClick={() => set({ step: step - 1 })}>
            <IconBack /> Retour
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={next} disabled={!budgetCheck.ok} aria-disabled={!budgetCheck.ok}>
          {isLast ? "Voir mes recommandations" : current === "usages" && !s.usages.length ? "Passer" : "Suivant"}
        </button>
      </div>
      {!budgetCheck.ok && <p id="budget-erreur" role="alert" className="text-sm text-warn mt-3">{budgetCheck.error}</p>}
    </div>
  );
}
