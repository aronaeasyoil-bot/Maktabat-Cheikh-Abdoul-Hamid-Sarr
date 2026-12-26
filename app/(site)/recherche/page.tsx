import { Suspense } from "react";
import { SearchView } from "@/components/views.tsx";
export const metadata = { title: "Recherche", alternates: { canonical: "/recherche" } };
export default function Page() { return <Suspense><SearchView /></Suspense>; }
