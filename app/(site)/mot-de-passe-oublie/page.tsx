import { Suspense } from "react";
import { AuthForm } from "@/components/account.tsx";
export const metadata = { title: "Mot de passe oublié", robots: { index: false } };
export default function Page() { return <Suspense><AuthForm key="forgot" mode="forgot" /></Suspense>; }
