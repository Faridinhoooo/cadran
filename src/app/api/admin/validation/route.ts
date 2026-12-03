import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";
import { readValidations, writeValidations } from "@/lib/validation-data";

export const dynamic = "force-dynamic";

const notFound = () => new NextResponse("Not Found", { status: 404 });

/** Décisions manuelles de l'éditeur, écrites dans data/sources/validations.json. Introuvable hors de l'ordinateur local. */
export async function POST(req: Request) {
  if (!adminEnabled()) return notFound();
  // Même origine uniquement : une page tierce ouverte dans le navigateur ne peut pas écrire.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse("Forbidden", { status: 403 });
  const body = (await req.json().catch(() => null)) as { id?: string; action?: string; url?: string; verdict?: string } | null;
  if (!body?.id || !/^[a-z0-9-]+$/.test(body.id)) return NextResponse.json({ error: "Fiche invalide" }, { status: 400 });

  const v = readValidations();
  const e = { ...(v.models[body.id] ?? {}) };
  if (body.action === "valider") e.validated_at = new Date().toISOString().slice(0, 10);
  else if (body.action === "annuler") delete e.validated_at;
  else if (body.action === "photo" && body.url && (body.verdict === "ok" || body.verdict === "incorrecte" || body.verdict === "effacer")) {
    const photos = { ...(e.photos ?? {}) };
    if (body.verdict === "effacer") delete photos[body.url];
    else photos[body.url] = body.verdict;
    e.photos = photos;
    if (!Object.keys(photos).length) delete e.photos;
  } else return NextResponse.json({ error: "Action inconnue" }, { status: 400 });

  if (Object.keys(e).length) v.models[body.id] = e;
  else delete v.models[body.id];
  writeValidations(v);
  return NextResponse.json({ ok: true, entry: v.models[body.id] ?? null });
}

export const GET = () => notFound();
