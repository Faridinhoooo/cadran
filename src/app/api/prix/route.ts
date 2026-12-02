import { NextResponse } from "next/server";
import { currentBestPrices } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Meilleurs prix actuels de toutes les capacités suivies (aucun paramètre : rien sur le visiteur n'est transmis). */
export function GET() {
  return NextResponse.json(currentBestPrices(), { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
}
