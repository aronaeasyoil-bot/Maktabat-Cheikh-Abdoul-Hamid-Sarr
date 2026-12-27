import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/server/http.ts";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV === "preview") return { rules: [{ userAgent: ["facebookexternalhit", "WhatsApp", "Twitterbot", "TelegramBot", "LinkedInBot"], allow: "/", disallow: ["/admin", "/api/"] }, { userAgent: "*", disallow: "/" }] };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/profil"] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
