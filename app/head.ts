import type { Metadata, Viewport } from "next";
import { DICTS } from "@/lib/i18n.ts";
import { siteUrl } from "@/lib/server/http.ts";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#090909" };
/** Avant le premier affichage : thème et langue choisis sur l'appareil, sans attendre le serveur. */
export const BOOT = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event('mk-install'))});
(function(d,c){if(/mk_theme=light/.test(c)){d.dataset.theme='light';var m=document.querySelector('meta[name="theme-color"]');m&&m.setAttribute('content','#ffffff')}
var l=(c.match(/mk_lang=(ar|en|wo)/)||[])[1];if(l){d.lang=l;d.dir=l==='ar'?'rtl':'ltr';d.dataset.wait='1';setTimeout(function(){delete d.dataset.wait},3000)}})(document.documentElement,document.cookie)`;
export async function generateMetadata(): Promise<Metadata> {
  const description = DICTS.fr.tagline;
  return {
    metadataBase: new URL(siteUrl()), title: { default: "Majalis Hamidiya · Cheikh Abdoul Hamid Sarr", template: "%s | Majalis Hamidiya" }, description,
    applicationName: "Majalis Hamidiya", manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-180.png" },
    appleWebApp: { capable: true, title: "Majalis", statusBarStyle: "black-translucent" },
    openGraph: { type: "website", siteName: "Majalis Hamidiya", locale: "fr_SN", title: "Majalis Hamidiya · Cheikh Abdoul Hamid Sarr", description, images: [{ url: "/assets/images/partage.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Cheikh Abdoul Hamid Sarr" }] },
    twitter: { card: "summary_large_image" },
    robots: process.env.VERCEL_ENV === "preview" ? { index: false } : undefined,
  };
}
