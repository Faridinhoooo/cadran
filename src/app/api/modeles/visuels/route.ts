import { catalogSummaries } from "@/lib/queries";
import { cardVisual } from "@/lib/visual";

// La liste des favoris reste dans le navigateur, même au chargement des vignettes.
export const dynamic = "force-dynamic";
export function GET() {
  const visuals = Object.fromEntries(catalogSummaries().map(m =>
    [m.id, cardVisual(m.thumb, m.form_factor, m.brand_id, m.id)]));
  return Response.json(visuals, { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
}
