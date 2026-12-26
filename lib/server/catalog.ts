import "server-only";
import { bundledCatalog, hasDatabase, query } from "./db.ts";
import type { Collection, Media, Source } from "../catalog-build.ts";

export type PublicMedia = Pick<Media, "id" | "kind" | "title" | "collection" | "category" | "duration" | "cover" | "addedAt" | "featured" | "description">;
export type Catalog = { collections: Collection[]; media: PublicMedia[]; popular: string[] };

const cache = globalThis as unknown as { __cat?: { at: number; value: Promise<Catalog> }; __bundled?: ReturnType<typeof bundledCatalog> };
const bundled = () => (cache.__bundled ??= bundledCatalog());
export const refreshCatalog = () => { cache.__cat = undefined; };

export function getCatalog(): Promise<Catalog> {
  if (cache.__cat && Date.now() - cache.__cat.at < 30_000) return cache.__cat.value;
  const value = load();
  cache.__cat = { at: Date.now(), value };
  value.catch(refreshCatalog);
  return value;
}
async function load(): Promise<Catalog> {
  let collections: Collection[], media: PublicMedia[], popular: string[] = [];
  if (hasDatabase()) {
    collections = await query<Collection>(`select id,title,category,cover,sort as "order",description from collections where not hidden order by sort`);
    media = await query<PublicMedia>(`select id,kind,title,collection_id as collection,category,duration,cover,to_char(added_at,'YYYY-MM-DD') as "addedAt",featured,description
      from media where status='ready' and not missing order by sort,title`);
    popular = (await query<{ media_id: string }>("select media_id from plays group by media_id order by count(*) desc limit 30")).map((r) => r.media_id);
  } else {
    const c = await bundled();
    collections = c.collections;
    media = c.media.filter((m) => m.status === "ready").sort((a, b) => a.order - b.order)
      .map(({ id, kind, title, collection, category, duration, cover, addedAt }) => ({ id, kind, title, collection, category, duration, cover, addedAt }));
  }
  const used = new Set(media.map((m) => m.collection));
  collections = collections.filter((c) => used.has(c.id));
  const shown = new Set(collections.map((c) => c.id));
  return { collections, media: media.filter((m) => shown.has(m.collection)), popular };
}

export async function getSource(id: string): Promise<(Source & { bytes: number; mime: string }) | null> {
  if (hasDatabase()) {
    const [r] = await query<{ source: Source; bytes: string; mime: string }>(
      "select m.source,m.bytes,m.mime from media m join collections c on c.id=m.collection_id where m.id=$1 and m.status='ready' and not m.missing and not c.hidden", [id]);
    return r ? { ...r.source, bytes: Number(r.bytes), mime: r.mime } : null;
  }
  const c = await bundled();
  const m = c.media.find((x) => x.id === id && x.status === "ready");
  return m && c.sources[id] ? { ...c.sources[id], bytes: m.bytes, mime: m.mime } : null;
}

export const DEFAULTS = { price: "500", supportEmail: "contact@maktabatchs.org", waveQr: "", wavePhone: "", dailyAudio: "", dailyVideo: "", openAccess: "" };
export type Settings = typeof DEFAULTS;
export async function getSettings(): Promise<Settings> {
  if (!hasDatabase()) return { ...DEFAULTS };
  const rows = await query<{ key: keyof Settings; value: string }>("select key,value from settings");
  return { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}
