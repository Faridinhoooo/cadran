import { SEGMENT_LABELS, type Segment } from "@/lib/chips";

const LEVEL: Record<Segment, number> = { entree: 1, milieu: 2, haut: 3 };

/**
 * Badge de gamme : trois barres de niveau croissantes (1 à 3 pleines), ton neutre.
 * Pas de triangles ni de rouge/orange, qui se lisent comme un avertissement.
 */
export function SegmentBadge({ seg, small = false, title }: { seg: Segment; small?: boolean; title?: string }) {
  const level = LEVEL[seg];
  return (
    <p
      title={title}
      className={`mt-2 inline-flex items-center gap-1.5 font-semibold px-2.5 py-1 rounded-full bg-panel-2 text-text ${small ? "text-[11px]" : "text-xs"}`}
    >
      <svg viewBox="0 0 14 12" width={small ? 13 : 14} height={small ? 11 : 12} aria-hidden className="shrink-0">
        {[0, 1, 2].map((i) => (
          <rect key={i} x={i * 5} y={8 - i * 4} width="3.5" height={4 + i * 4} rx="1.2" fill="currentColor" opacity={i < level ? 1 : 0.22} />
        ))}
      </svg>
      {SEGMENT_LABELS[seg]}
    </p>
  );
}
