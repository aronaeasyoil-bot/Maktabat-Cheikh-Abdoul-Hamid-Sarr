import { Library } from "@/components/views.tsx";
import { officialPlaylists } from "@/lib/server/content.ts";
export const metadata = { title: "Bibliothèque : collections et dossiers", description: "Toutes les collections d'enseignements, conférences, gamou, ziar et khoutbas de Cheikh Abdoul Hamid Sarr.", alternates: { canonical: "/bibliotheque" } };
export default async function Page() { return <Library official={await officialPlaylists()} />; }
