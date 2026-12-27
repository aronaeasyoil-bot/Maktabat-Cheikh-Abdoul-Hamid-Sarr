import { notFound } from "next/navigation";
import { CollectionView } from "@/components/views.tsx";
import { getCatalog } from "@/lib/server/catalog.ts";
type P = { params: Promise<{ id: string }> };
const find = async (p: P["params"]) => { const { id } = await p; return (await getCatalog()).collections.find((c) => c.id === id); };
export async function generateMetadata({ params }: P) {
  const c = await find(params);
  return c ? { title: c.title, description: c.description ?? `${c.title} à écouter en ligne sur la Maktabat Cheikh Abdoul Hamid Sarr.`, alternates: { canonical: `/collections/${c.id}` }, openGraph: { title: c.title, images: [c.cover] } } : {};
}
export const generateStaticParams = async () => (await getCatalog()).collections.map(({ id }) => ({ id }));
export default async function Page({ params }: P) { const c = await find(params); if (!c) notFound(); return <CollectionView id={c.id} />; }
