import "server-only";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { inOrder } from "../folders.ts";
import { bundledCatalog, hasDatabase, query } from "./db.ts";
import { hasMail } from "./mail.ts";
import { hasWaveApi } from "./pay.ts";
import type { Collection, Media, Source } from "../catalog-build.ts";

export type PublicMedia = Pick<Media, "id" | "kind" | "title" | "collection" | "category" | "duration" | "cover" | "addedAt" | "featured" | "description" | "part">;
export type Catalog = { collections: Collection[]; media: PublicMedia[]; popular: string[] };

const cache = globalThis as unknown as { __bundled?: ReturnType<typeof bundledCatalog> };
const bundled = () => (cache.__bundled ??= bundledCatalog());

/** Données publiques gardées en mémoire par l'hébergeur : la base n'est relue que toutes les 5 minutes, ou après une modification. */
const LIFE = 300;
export const keep = <T,>(name: string, fn: () => Promise<T>) => unstable_cache(fn, ["mk3", name, String(hasDatabase())], { revalidate: LIFE, tags: ["public"] });
export const refreshCatalog = () => { revalidateTag("public", { expire: 0 }); revalidatePath("/", "layout"); };
export const getCatalog = keep("catalog", load);
async function load(): Promise<Catalog> {
  let collections: Collection[], media: (PublicMedia & { order?: number })[], popular: string[] = [];
  if (hasDatabase()) {
    collections = await query<Collection>(`select id,title,category,cover,sort as "order",description,premium from collections where not hidden order by sort`);
    media = await query(`select id,kind,title,collection_id as collection,part,sort as "order",category,duration,cover,to_char(added_at,'YYYY-MM-DD') as "addedAt",featured,description
      from media where status='ready' and not missing order by sort,title`);
    popular = (await query<{ media_id: string }>("select media_id from plays group by media_id order by count(*) desc limit 30")).map((r) => r.media_id);
  } else {
    const c = await bundled();
    collections = c.collections;
    media = c.media.filter((m) => m.status === "ready")
      .map(({ id, kind, title, collection, part, order, category, duration, cover, addedAt }) => ({ id, kind, title, collection, part, order, category, duration, cover, addedAt }));
  }
  const used = new Set(media.map((m) => m.collection));
  collections = collections.filter((c) => used.has(c.id));
  const shown = new Set(collections.map((c) => c.id));
  const rank = new Map(collections.map((c, i) => [c.id, i]));
  const key = (m: PublicMedia & { order?: number }) => ({ part: m.part ?? "", kind: m.kind, order: m.order ?? 0, title: m.title });
  media = media.filter((m) => shown.has(m.collection)).sort((a, b) => rank.get(a.collection)! - rank.get(b.collection)! || inOrder(key(a), key(b)));
  // Champs vides retirés : la page pèse moins lourd.
  return { collections, media: media.map(({ order: _o, ...m }) => Object.fromEntries(Object.entries(m).filter(([, v]) => v != null && v !== "" && v !== false)) as PublicMedia), popular };
}

export async function getSource(id: string): Promise<(Source & { bytes: number; mime: string; duration: number; premium: boolean }) | null> {
  if (hasDatabase()) {
    const [r] = await query<{ source: Source; bytes: string; mime: string; duration: number; premium: boolean }>(
      "select m.source,m.bytes,m.mime,m.duration,c.premium from media m join collections c on c.id=m.collection_id where m.id=$1 and m.status='ready' and not m.missing and not c.hidden", [id]);
    return r ? { ...r.source, bytes: Number(r.bytes), mime: r.mime, duration: r.duration, premium: r.premium } : null;
  }
  const c = await bundled();
  const m = c.media.find((x) => x.id === id && x.status === "ready");
  return m && c.sources[id] ? { ...c.sources[id], bytes: m.bytes, mime: m.mime, duration: m.duration, premium: false } : null;
}

export const DEFAULTS = { price: "500", supportEmail: "contact@maktabatchs.org", whatsapp: "+221 77 310 16 95", waveQr: "", wavePhone: "", dailyAudio: "", dailyVideo: "", openAccess: "", freeMinute: "" };
export type Settings = typeof DEFAULTS;
/** Réglages relus en direct : utilisés pour l'accès aux médias et les paiements. */
export async function getSettings(): Promise<Settings> {
  if (!hasDatabase()) return { ...DEFAULTS };
  const rows = await query<{ key: keyof Settings; value: string }>("select key,value from settings");
  return { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}

export const publicConfig = keep("config", async () => {
  const s = await getSettings();
  return {
    price: Number(s.price), pay: hasWaveApi() ? "wave" as const : s.waveQr || s.wavePhone ? "qr" as const : null, waveQr: s.waveQr, wavePhone: s.wavePhone, mail: hasMail(),
    supportEmail: s.supportEmail, whatsapp: s.whatsapp, dailyAudio: s.dailyAudio, dailyVideo: s.dailyVideo, open: s.openAccess === "1", free: s.freeMinute === "1",
  };
});
