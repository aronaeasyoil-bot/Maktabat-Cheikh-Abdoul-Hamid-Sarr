import { Home } from "@/components/views.tsx";
import { listDocs } from "@/lib/server/content.ts";
import { siteUrl } from "@/lib/server/http.ts";

export const metadata = { alternates: { canonical: "/" } };
export default async function Page() {
  const url = siteUrl();
  const ld = { "@context": "https://schema.org", "@type": "WebSite", name: "Nafahat Hamidiya · Cheikh Abdoul Hamid Sarr", url, potentialAction: { "@type": "SearchAction", target: `${url}/recherche?q={q}`, "query-input": "required name=q" } };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} /><Home docs={await listDocs()} /></>;
}
