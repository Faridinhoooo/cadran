import { NextResponse } from "next/server";
import { challengeReply, notificationStatus } from "@/lib/ebay-deletion";

// Adresse de notification eBay « suppression de compte » (voir src/lib/ebay-deletion.ts).
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** Validation de l'adresse par eBay. */
export function GET(req: Request) {
  const r = challengeReply(req.url);
  return NextResponse.json(r.body, { status: r.status, headers: noStore });
}

/**
 * Notification de suppression : signature X-EBAY-SIGNATURE vérifiée (412 si absente ou fausse), puis acquittée (204).
 * Le contenu n'est ni traité ni journalisé : PICKJUST ne conserve aucune donnée de compte eBay.
 */
export async function POST(req: Request) {
  const status = await notificationStatus(await req.text(), req.headers.get("x-ebay-signature"));
  return new Response(null, { status, headers: noStore });
}
