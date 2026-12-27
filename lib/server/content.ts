import "server-only";
import { hasDatabase, query } from "./db.ts";
import { keep } from "./catalog.ts";
import type { Playlist } from "./me.ts";

export type Doc = { id: string; kind: string; title: string; author: string | null; summary: string | null; cover: string | null; file_url: string | null };
export const listDocs = keep("docs", async (): Promise<Doc[]> =>
  hasDatabase() ? query<Doc>("select id,kind,title,author,summary,cover,file_url from documents where published order by created_at desc") : []);
export const getDoc = async (id: string) =>
  hasDatabase() && /^[0-9a-f-]{36}$/.test(id) ? (await query<Doc & { body: string | null }>("select id,kind,title,author,summary,cover,file_url,body from documents where id=$1 and published", [id]))[0] ?? null : null;
export const officialPlaylists = keep("lists", async (): Promise<Playlist[]> =>
  hasDatabase() ? query<Playlist>(`select p.id,p.title,coalesce(json_agg(i.media_id order by i.sort) filter (where i.media_id is not null),'[]') as items
    from playlists p left join playlist_items i on i.playlist_id=p.id where p.user_id is null and p.published group by p.id order by p.updated_at desc`) : []);
