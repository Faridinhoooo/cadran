/**
 * Garde-fou à l'import (04-12-2026) : signale, sans rien bloquer ni modifier, les valeurs de type d'écran, de puce ou de caméras
 * qui ne ressemblent pas à ce qu'elles prétendent être, quelle que soit la marque.
 * Origine : 37 valeurs mi.com mal lues (« Dot Drop » comme type d'écran, « Puissant » comme puce, caméras sans capteur principal).
 */
import type { DatabaseSync } from "node:sqlite";

/** Type d'écran : une technologie (« pOLED », « TFTLCD » et « Super Retina XDR » compris). */
const SCREEN = /AMOLED|OLED|LCD|\bIPS\b|LTPO|Retina/i;
/** Puce : une famille connue suivie d'un numéro de modèle (« Snapdragon » seul ou « Kryo 685 » ne sont pas des puces) ;
 * « Tensor » seul est le nom officiel de la première puce Google (Pixel 6) ; « MT6765H » est la référence MediaTek publiée par HONOR (X7a). */
const CHIP = /\b(?:Snapdragon|Dimensity|Helio|MediaTek|UNISOC|Unisoc|Tensor|Exynos|XRING|Xring|Kirin|Apple)\b\s*\S*\d|^A\d{2}\b|^(?:Google )?Tensor$|^MT\d{4}[A-Z]?$/;
/** Caméras : un capteur principal nommé (« principal », « Fusion » chez Apple), ou la notation « 50 Mpx + 12 Mpx » dont le premier est le principal. */
const CAMERAS = /principal|Fusion|^\d+(?:,\d+)? Mpx(?: \([^)]*\))? \+/;

export interface SuspectSpec { model_id: string; key: string; value: string; source_name: string }

export function isSuspectSpec(key: string, value: unknown): boolean {
  const v = String(value);
  if (key === "screen_tech") return !SCREEN.test(v);
  if (key === "chip") return !CHIP.test(v);
  if (key === "cameras") return !CAMERAS.test(v);
  return false;
}

export function suspectSpecs(db: DatabaseSync): SuspectSpec[] {
  const rows = db.prepare(`SELECT s.model_id, s.key, s.value, s.source_name FROM specs s JOIN models m ON m.id=s.model_id
    WHERE s.kind='annonce' AND s.key IN ('screen_tech','chip','cameras') AND m.is_test=0 ORDER BY s.model_id, s.key`).all() as unknown as SuspectSpec[];
  return rows.filter((r) => isSuspectSpec(r.key, JSON.parse(r.value)));
}
