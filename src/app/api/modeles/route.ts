import { NextResponse } from "next/server";
import { brandAliases, catalogSummaries } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * Liste des modèles du catalogue pour la recherche de l'en-tête. Aucun paramètre : la saisie du visiteur reste dans
 * son navigateur, le filtrage se fait localement (même règle que la recherche du catalogue, src/lib/search.ts).
 */
export function GET() {
  const models = catalogSummaries().map((m) => ({
    id: m.id, name: m.name, brand_id: m.brand_id, brand_name: m.brand_name, series_name: m.series_name, release_date: m.release_date,
  }));
  return NextResponse.json({ models, brands: brandAliases() }, { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
}
