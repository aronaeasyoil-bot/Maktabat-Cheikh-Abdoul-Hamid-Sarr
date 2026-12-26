import "../globals.css";
import { cookies } from "next/headers";
import type { Metadata, Viewport } from "next";
import { fonts } from "../fonts.ts";
import { Shell } from "@/components/shell.tsx";
import { DICTS, isLang } from "@/lib/i18n.ts";
import { getCatalog, getSettings } from "@/lib/server/catalog.ts";
import { siteUrl } from "@/lib/server/http.ts";
import { hasMail } from "@/lib/server/mail.ts";
import { getMe } from "@/lib/server/me.ts";
import { hasWaveApi } from "@/lib/server/pay.ts";

const theme = async () => ((await cookies()).get("mk_theme")?.value === "light" ? "light" : "dark");
export const generateViewport = async (): Promise<Viewport> => ({ width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: (await theme()) === "light" ? "#ffffff" : "#090909" });
export async function generateMetadata(): Promise<Metadata> {
  const description = DICTS.fr.tagline;
  return {
    metadataBase: new URL(siteUrl()), title: { default: "Maktabat Cheikh Abdoul Hamid Sarr", template: "%s | Maktabat" }, description,
    applicationName: "Maktabat", manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-180.png" },
    appleWebApp: { capable: true, title: "Maktabat", statusBarStyle: "black-translucent" },
    openGraph: { type: "website", siteName: "Maktabat", locale: "fr_SN", title: "Maktabat Cheikh Abdoul Hamid Sarr", description, images: [{ url: "/assets/images/photo-1.jpg", width: 1254, height: 1254 }] },
    twitter: { card: "summary_large_image" },
    robots: process.env.VERCEL_ENV === "preview" ? { index: false } : undefined,
  };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [catalog, me, s, jar] = await Promise.all([getCatalog(), getMe(), getSettings(), cookies()]);
  const l = jar.get("mk_lang")?.value, lang = isLang(l) ? l : "fr";
  const config = {
    price: Number(s.price), pay: hasWaveApi() ? "wave" as const : s.waveQr || s.wavePhone ? "qr" as const : null, waveQr: s.waveQr, wavePhone: s.wavePhone, mail: hasMail(),
    supportEmail: s.supportEmail, dailyAudio: s.dailyAudio, dailyVideo: s.dailyVideo, open: s.openAccess === "1", day: Math.floor(Date.now() / 86400_000),
  };
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} data-theme={await theme()} className={fonts} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event('mk-install'))})" }} />
        <Shell catalog={catalog} me={me} lang={lang} config={config}>{children}</Shell>
      </body>
    </html>
  );
}
