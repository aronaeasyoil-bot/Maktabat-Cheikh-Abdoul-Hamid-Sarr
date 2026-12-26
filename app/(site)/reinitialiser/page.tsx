import { Suspense } from "react";
import { AuthForm } from "@/components/account.tsx";
export const metadata = { title: "Nouveau mot de passe", robots: { index: false } };
export default function Page() { return <Suspense><AuthForm key="reset" mode="reset" /></Suspense>; }
