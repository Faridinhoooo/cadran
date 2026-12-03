import { NextResponse } from "next/server";

// Administration éditoriale : réponse 404 avant tout rendu hors de l'ordinateur local (next dev).
// Limité aux adresses d'administration : les autres pages ne passent pas par ce filtre.
export function middleware() {
  if (process.env.NODE_ENV === "development" && process.env.VERCEL !== "1" && process.env.ADMIN_DISABLED !== "1") return NextResponse.next();
  return new NextResponse("Not Found", { status: 404, headers: { "x-robots-tag": "noindex" } });
}

export const config = { matcher: ["/admin", "/admin/:path*", "/api/admin/:path*"] };
