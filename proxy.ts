import { NextResponse, type NextRequest } from "next/server";

/** Aperçus de lien (WhatsApp, Facebook…) : ils lisent la page d'inscription à l'adresse demandée. */
const PREVIEW = /facebookexternalhit|facebot|whatsapp|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i;

/** Sans compte, toute page du site mène à l'inscription. La session elle-même est vérifiée par /api/me/state et /api/stream. */
export function proxy(req: NextRequest) {
  // Photo ouverte seule dans un onglet pour l'enregistrer : retour au site.
  if (/^\/(assets\/|_next\/image)/.test(req.nextUrl.pathname)) return NextResponse.redirect(new URL("/", req.url), 307);
  if (req.cookies.has("mk_session") || req.cookies.has("mk_admin")) return NextResponse.next();
  const to = req.nextUrl.clone(), from = req.nextUrl.pathname;
  to.pathname = "/inscription"; to.search = "";
  if (PREVIEW.test(req.headers.get("user-agent") ?? "")) return NextResponse.rewrite(to);
  if (req.cookies.has("mk_known")) to.pathname = "/connexion"; // déjà inscrit sur cet appareil
  if (from !== "/") to.searchParams.set("suite", from);
  const r = NextResponse.redirect(to, 307);
  r.headers.set("cache-control", "no-store");
  return r;
}
export const config = {
  matcher: [
    { source: "/assets/:path*", has: [{ type: "header", key: "sec-fetch-dest", value: "document" }] },
    { source: "/_next/image", has: [{ type: "header", key: "sec-fetch-dest", value: "document" }] },
    "/((?!api/|_next/|assets/|admin(?:/|$)|connexion$|inscription$|mot-de-passe-oublie$|reinitialiser$|[^/]+\\.(?:png|svg|js|html|txt|xml|webmanifest)$).*)"],
};
