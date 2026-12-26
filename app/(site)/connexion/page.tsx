import { Suspense } from "react";
import { AuthForm } from "@/components/account.tsx";
export const metadata = { title: "Se connecter", robots: { index: false } };
export default function Page() { return <Suspense><AuthForm key="login" mode="login" /></Suspense>; }
