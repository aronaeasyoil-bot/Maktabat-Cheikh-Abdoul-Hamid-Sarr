import { Documents } from "@/components/views.tsx";
import { listDocs } from "@/lib/server/content.ts";
export const metadata = { title: "Bibliothèque numérique", alternates: { canonical: "/documents" } };
export default async function Page() { return <Documents docs={await listDocs()} />; }
