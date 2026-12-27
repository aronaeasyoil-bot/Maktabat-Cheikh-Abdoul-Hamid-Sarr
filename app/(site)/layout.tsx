import "../globals.css";
import type { Metadata, Viewport } from "next";
import { fonts } from "../fonts.ts";
import { Shell } from "@/components/shell.tsx";
import { DICTS } from "@/lib/i18n.ts";
import { getCatalog, publicConfig } from "@/lib/server/catalog.ts";
import { siteUrl } from "@/lib/server/http.ts";
import { hasDatabase } from "@/lib/server/db.ts";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#090909" };
/** Pages préparées à l'avance et servies au plus près du visiteur ; refaites après chaque modification. */
export const revalidate = 300;
/** Avant le premier affichage : thème et langue choisis sur l'appareil, sans attendre le serveur. */
const BOOT = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event('mk-install'))});
(function(d,c){if(/mk_theme=light/.test(c)){d.dataset.theme='light';var m=document.querySelector('meta[name="theme-color"]');m&&m.setAttribute('content','#ffffff')}
var l=(c.match(/mk_lang=(ar|en|wo)/)||[])[1];if(l){d.lang=l;d.dir=l==='ar'?'rtl':'ltr';d.dataset.wait='1';setTimeout(function(){delete d.dataset.wait},3000)}})(document.documentElement,document.cookie)`;
export async function generateMetadata(): Promise<Metadata> {
  const description = DICTS.fr.tagline;
  return {
    metadataBase: new URL(siteUrl()), title: { default: "Maktabat Cheikh Abdoul Hamid Sarr", template: "%s | Maktabat" }, description,
    applicationName: "Maktabat", manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-180.png" },
    appleWebApp: { capable: true, title: "Maktabat", statusBarStyle: "black-translucent" },
    openGraph: { type: "website", siteName: "Maktabat", locale: "fr_SN", title: "Maktabat Cheikh Abdoul Hamid Sarr", description, images: [{ url: "/assets/images/partage.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Cheikh Abdoul Hamid Sarr" }] },
    twitter: { card: "summary_large_image" },
    robots: process.env.VERCEL_ENV === "preview" ? { index: false } : undefined,
  };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [catalog, config] = await Promise.all([getCatalog(), publicConfig()]);
  return (
    <html lang="fr" dir="ltr" data-theme="dark" className={fonts} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <Shell catalog={catalog} accounts={hasDatabase()} config={{ ...config, day: Math.floor(Date.now() / 86400_000) }}>{children}</Shell>
      </body>
    </html>
  );
}
