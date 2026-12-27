import { notFound } from "next/navigation";
import { MediaView } from "@/components/views.tsx";
import { getCatalog } from "@/lib/server/catalog.ts";
import { siteUrl } from "@/lib/server/http.ts";
type P = { params: Promise<{ id: string }> };
const find = async (p: P["params"]) => {
  const { id } = await p, { media, collections } = await getCatalog(), m = media.find((x) => x.id === id);
  return m && { m, c: collections.find((c) => c.id === m.collection)! };
};
export async function generateMetadata({ params }: P) {
  const f = await find(params);
  return f ? { title: f.m.title, description: f.m.description ?? `${f.m.title}, ${f.c.title}. À écouter sur la Maktabat Cheikh Abdoul Hamid Sarr.`, alternates: { canonical: `/ecouter/${f.m.id}` }, openGraph: { title: f.m.title, images: [f.m.cover] } } : {};
}
export const generateStaticParams = async () => [];
export default async function Page({ params }: P) {
  const f = await find(params);
  if (!f) notFound();
  const { m, c } = f, url = siteUrl();
  const ld = {
    "@context": "https://schema.org", "@type": m.kind === "video" ? "VideoObject" : "AudioObject", name: m.title, description: `${m.title}, ${c.title}`, duration: `PT${Math.round(m.duration)}S`, uploadDate: m.addedAt,
    thumbnailUrl: new URL(m.cover, url).href, url: `${url}/ecouter/${m.id}`, isAccessibleForFree: false, publisher: { "@type": "Organization", name: "Maktabat Cheikh Abdoul Hamid Sarr" },
  };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} /><MediaView id={m.id} /></>;
}
