import { notFound } from "next/navigation";
import { SectionView } from "@/components/views.tsx";
import { DICTS } from "@/lib/i18n.ts";
import { CATEGORIES } from "@/lib/titles.ts";
type P = { params: Promise<{ key: string }> };
const EXTRA: Record<string, string> = { reprendre: DICTS.fr.continueL, nouveautes: DICTS.fr.newest, "plus-ecoutes": DICTS.fr.popular, "pour-vous": DICTS.fr.forYou };
export async function generateMetadata({ params }: P) { const { key } = await params; return { title: EXTRA[key] ?? DICTS.fr[key as "gamou"], alternates: { canonical: `/section/${key}` } }; }
export const generateStaticParams = () => [...CATEGORIES, ...Object.keys(EXTRA)].map((key) => ({ key }));
export default async function Page({ params }: P) { const { key } = await params; if (!EXTRA[key] && !CATEGORIES.includes(key as never)) notFound(); return <SectionView key={key} k={key} />; }
