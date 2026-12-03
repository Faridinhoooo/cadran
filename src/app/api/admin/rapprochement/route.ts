import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";
import { decideProposal, readProposals } from "../../../../../scripts/feed-matching";

export const dynamic = "force-dynamic";

const notFound = () => new NextResponse("Not Found", { status: 404 });

/** Décision manuelle sur une proposition de rapprochement. Introuvable hors de l'ordinateur local. */
export async function POST(req: Request) {
  if (!adminEnabled()) return notFound();
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse("Forbidden", { status: 403 });
  const body = (await req.json().catch(() => null)) as { key?: string; action?: string } | null;
  if (!body?.key || !/^(gtin|mpn):[A-Z0-9\-\/.]{4,40}$/i.test(body.key)) return NextResponse.json({ error: "Proposition invalide" }, { status: 400 });
  if (body.action !== "valider" && body.action !== "rejeter" && body.action !== "annuler") return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  const r = decideProposal(body.key, body.action);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  return NextResponse.json({ ok: true, proposal: readProposals().proposals[body.key] });
}

export const GET = () => notFound();
