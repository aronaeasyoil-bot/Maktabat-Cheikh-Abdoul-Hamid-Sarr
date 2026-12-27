import { PlaylistView } from "@/components/views.tsx";
import { officialPlaylists } from "@/lib/server/content.ts";
export const metadata = { title: "Playlist", robots: { index: false } };
export const generateStaticParams = async () => [];
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <PlaylistView id={id} official={(await officialPlaylists()).find((p) => p.id === id) ?? null} />; }
