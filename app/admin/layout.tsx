import "./admin.css";
import { fonts } from "../fonts.ts";
export const metadata = { title: "Administration | Nafahat Hamidiya", robots: { index: false, follow: false }, icons: { icon: "/favicon.svg" } };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="fr" className={fonts}><body>{children}</body></html>; }
