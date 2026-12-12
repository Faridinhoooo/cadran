import { adminEnabled } from "@/lib/admin";
import { increment } from "@/lib/local-stats";
import { brands, getModel } from "@/lib/queries";
import { BUDGET_MIN, BUDGET_MAX } from "@/lib/money";

const merchants = ["fnac.com","darty.com","boulanger.com","store.google.com","google.com","idealo.fr","backmarket.fr","ebay.fr","leboncoin.fr","amazon.fr","samsung.com","cdiscount.com","mi.com","rueducommerce.fr","apple.com","e.leclerc","honor.com","pixmania.fr"];

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!adminEnabled() || !origin || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    || new URL(origin).host !== req.headers.get("host")) return new Response(null, { status: 404 });
  const bad = () => new Response(null, { status: 400 });
  if (!req.headers.get("content-type")?.startsWith("application/json") || Number(req.headers.get("content-length")) > 2048) return bad();
  const data = await req.json().catch(() => null);
  const rows: [string,string,number][] = [];
  if (data?.kind === "quiz" && Number.isFinite(data.budget) && data.budget >= BUDGET_MIN && data.budget <= BUDGET_MAX && Array.isArray(data.brands)) {
    rows.push(["quiz", "total", 1], ["budget", "centimes", Math.round(data.budget * 100)]);
    for (const b of brands()) if (data.brands.includes(b.id)) rows.push(["marque", b.name, 1]);
  } else if (data?.kind === "fiche" && typeof data.id === "string") {
    const m = getModel(data.id);
    if (!m) return bad();
    rows.push(["fiche", m.name, 1]);
  } else if (data?.kind === "clic" && typeof data.host === "string") {
    const domain = merchants.find(d => data.host === d || data.host.endsWith("." + d));
    if (!domain) return bad();
    rows.push(["clic", domain, 1]);
  } else return bad();
  increment(rows);
  return new Response(null, { status: 204 });
}
