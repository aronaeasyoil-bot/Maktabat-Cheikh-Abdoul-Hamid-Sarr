import "../globals.css";
import { fonts } from "../fonts.ts";
import { BOOT } from "../head.ts";
import { Shell } from "@/components/shell.tsx";
import { getCatalog, publicConfig } from "@/lib/server/catalog.ts";
import { hasDatabase } from "@/lib/server/db.ts";

export { generateMetadata, viewport } from "../head.ts";
/** Pages préparées à l'avance et servies au plus près du visiteur ; refaites après chaque modification. */
export const revalidate = 300;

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
