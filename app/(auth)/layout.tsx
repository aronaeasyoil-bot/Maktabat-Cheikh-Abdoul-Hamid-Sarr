import "../globals.css";
import { fonts } from "../fonts.ts";
import { BOOT } from "../head.ts";
import { Entry } from "@/components/shell.tsx";
import { publicConfig } from "@/lib/server/catalog.ts";
import { hasDatabase } from "@/lib/server/db.ts";

export { generateMetadata, viewport } from "../head.ts";
export const revalidate = 300;

/** Inscription et connexion : les seules pages ouvertes à tous, sans le catalogue. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const config = await publicConfig();
  return (
    <html lang="fr" dir="ltr" data-theme="dark" className={fonts} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <Entry accounts={hasDatabase()} config={{ ...config, day: 0 }}>{children}</Entry>
      </body>
    </html>
  );
}
