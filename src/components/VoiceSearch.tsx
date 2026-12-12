"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseSpoken, type VoiceBrand } from "@/lib/voice";
import { toParams } from "@/lib/answers";

// Recherche vocale de l'accueil. La dictée est celle du navigateur (Web Speech API : Chrome, Edge, Safari),
// gratuite et sans service ajouté par PickJust. Sans dictée (Firefox…), la même phrase peut être écrite.
// La phrase est analysée dans le navigateur, puis mène aux mêmes résultats que le questionnaire.

interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface RecognitionEvent { resultIndex: number; results: ArrayLike<RecognitionResult> }
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Le micro n'est pas autorisé. Autorise-le dans ton navigateur, ou écris ta phrase ci-dessous.",
  "service-not-allowed": "La dictée n'est pas disponible dans ce navigateur. Écris ta phrase ci-dessous.",
  "audio-capture": "Aucun micro détecté. Écris ta phrase ci-dessous.",
  "no-speech": "Je n'ai rien entendu. Touche le micro et parle après le signal.",
  network: "La dictée a besoin d'une connexion internet. Écris ta phrase ci-dessous.",
  "language-not-supported": "La dictée en français n'est pas disponible ici. Écris ta phrase ci-dessous.",
};

const EXAMPLE = "Un téléphone avec une bonne batterie et un bon appareil photo, moins de 400 €";

function Mic({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  );
}

export function VoiceSearch({ brands }: { brands: VoiceBrand[] }) {
  const router = useRouter();
  const ids = useId();
  const [supported, setSupported] = useState(true);
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const rec = useRef<Recognition | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setSupported(!!recognitionCtor());
    return () => rec.current?.abort();
  }, []);

  const parsed = useMemo(() => parseSpoken(text, brands), [text, brands]);

  function listen() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setSupported(false);
      requestAnimationFrame(() => field.current?.focus());
      return;
    }
    rec.current?.abort();
    const r = new Ctor();
    r.lang = "fr-FR";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setText(said.trim());
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setNotice(ERRORS[e.error] ?? "La dictée s'est interrompue. Réessaie ou écris ta phrase ci-dessous.");
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") setSupported(false);
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
    };
    rec.current = r;
    setNotice("");
    setText("");
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      setNotice("La dictée n'a pas pu démarrer. Écris ta phrase ci-dessous.");
    }
  }

  function openPanel() {
    setOpen(true);
    if (supported) listen();
    else requestAnimationFrame(() => field.current?.focus());
  }
  function close() {
    rec.current?.abort();
    setListening(false);
    setOpen(false);
    setNotice("");
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function go() {
    if (!parsed.answers) return;
    rec.current?.abort();
    router.push(`/resultats?${toParams(parsed.answers).toString()}`);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const refine = parsed.answers ? `/trouver?${toParams(parsed.answers).toString()}` : "/trouver";
  const hasText = text.trim().length > 0;

  if (!open)
    return (
      <div className="flex justify-center">
        <button ref={trigger} type="button" onClick={openPanel} className="pj-voice-trigger group" aria-expanded={false} aria-controls={`${ids}-panel`}>
          <span className="pj-voice-dot" aria-hidden><Mic size={18} /></span>
          {supported ? "Ou dis-le à voix haute" : "Ou décris-le en une phrase"}
        </button>
      </div>
    );

  return (
    <div ref={panel} id={`${ids}-panel`} role="region" aria-label="Recherche en une phrase" className="pj-card !transform-none text-left p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <button
          type="button"
          onClick={listening ? () => rec.current?.stop() : listen}
          className={`pj-voice-mic ${listening ? "is-on" : ""}`}
          aria-pressed={listening}
          aria-label={listening ? "Arrêter l'écoute" : supported ? "Parler" : "Dictée indisponible"}
          disabled={!supported && !listening}
        >
          <Mic size={24} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="font-semibold" aria-live="polite">
            {listening ? "Je t'écoute…" : hasText ? "Voilà ce que j'ai compris" : supported ? "Touche le micro et décris ton téléphone idéal" : "Décris ton téléphone idéal"}
          </p>
          <p className="text-sm text-muted mt-0.5">Par exemple : « {EXAMPLE} »</p>
        </div>
        <button type="button" onClick={close} className="shrink-0 -mr-1 -mt-1 grid place-items-center w-10 h-10 rounded-full text-muted hover:text-text hover:bg-panel" aria-label="Fermer">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      {notice && <p role="alert" className="mt-4 text-sm rounded-xl bg-red-soft px-4 py-3">{notice}</p>}

      <label htmlFor={`${ids}-text`} className="sr-only">Ta phrase</label>
      <textarea
        ref={field}
        id={`${ids}-text`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setNotice("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            go();
          }
        }}
        rows={2}
        readOnly={listening}
        placeholder={listening ? "" : "Écris ou corrige ta phrase ici"}
        className="mt-4 w-full resize-none rounded-2xl bg-page px-4 py-3 text-base leading-snug shadow-[inset_0_0_0_1.5px_var(--line)] focus:shadow-[inset_0_0_0_2px_var(--ink)] outline-none placeholder:text-muted/60"
      />

      {hasText && !listening && (
        <>
          {parsed.understood.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Critères compris">
              {parsed.understood.map((u) => (
                <li key={u.label} className="tag !py-1.5 !px-3 !text-[0.8rem]">
                  <span className="text-muted font-medium">{u.label} :</span> {u.value}
                </li>
              ))}
            </ul>
          )}
          {parsed.budgetIssue && <p className="mt-3 text-sm text-muted">{parsed.budgetIssue}</p>}
          <div className="mt-5 flex flex-col sm:flex-row gap-3">
            <button type="button" onClick={go} disabled={!parsed.answers} className="btn btn-red disabled:opacity-40 disabled:cursor-not-allowed">
              Voir mes recommandations
            </button>
            <Link href={refine} className="btn btn-ghost">Préciser avec le questionnaire</Link>
          </div>
          {parsed.answers && <p className="mt-3 text-xs text-muted">Ce qui n&apos;a pas été dit reste sans préférence, comme dans le questionnaire.</p>}
        </>
      )}

      {supported && (
        <p className="mt-4 text-xs text-muted">
          La voix est transcrite par le service de dictée de ton navigateur. PickJust ne reçoit ni ne garde aucun enregistrement.
        </p>
      )}
    </div>
  );
}
