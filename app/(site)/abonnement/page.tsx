import { Suspense } from "react";
import { Subscribe } from "@/components/account.tsx";
export const metadata = { title: "Abonnement", description: "Accès illimité aux audios et vidéos de Majalis Hamidiya.", alternates: { canonical: "/abonnement" } };
export default function Page() { return <Suspense><Subscribe /></Suspense>; }
