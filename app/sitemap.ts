import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/server/catalog.ts";
import { listDocs } from "@/lib/server/content.ts";
import { siteUrl } from "@/lib/server/http.ts";
import { CATEGORIES } from "@/lib/titles.ts";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const u = siteUrl(), [{ collections, media }, docs] = await Promise.all([getCatalog(), listDocs()]);
  return [...["", "/bibliotheque", "/documents", "/abonnement"].map((p) => ({ url: u + (p || "/") })), ...CATEGORIES.map((k) => ({ url: `${u}/section/${k}` })), ...collections.map((c) => ({ url: `${u}/collections/${c.id}` })),
    ...media.map((m) => ({ url: `${u}/ecouter/${m.id}`, lastModified: m.addedAt })), ...docs.map((d) => ({ url: `${u}/documents/${d.id}` }))];
}
