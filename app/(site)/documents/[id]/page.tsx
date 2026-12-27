import { cache } from "react";
import { notFound } from "next/navigation";
import { DocView } from "@/components/views.tsx";
import { getDoc } from "@/lib/server/content.ts";
type P = { params: Promise<{ id: string }> };
const doc = cache(getDoc);
export async function generateMetadata({ params }: P) { const d = await doc((await params).id); return d ? { title: d.title, description: d.summary ?? undefined } : {}; }
export const generateStaticParams = async () => [];
export default async function Page({ params }: P) { const d = await doc((await params).id); if (!d) notFound(); return <DocView d={d} />; }
