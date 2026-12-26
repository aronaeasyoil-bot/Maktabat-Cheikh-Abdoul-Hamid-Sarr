import { Suspense } from "react";
import { AuthForm } from "@/components/account.tsx";
export const metadata = { title: "Créer un compte", robots: { index: false } };
export default function Page() { return <Suspense><AuthForm key="signup" mode="signup" /></Suspense>; }
