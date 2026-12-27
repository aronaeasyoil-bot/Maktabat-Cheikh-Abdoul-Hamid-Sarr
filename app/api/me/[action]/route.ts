import { closeSession, hashPassword, limit, renewSession, requireUser, sha, COOKIE, uuid, verifyPassword } from "@/lib/server/auth.ts";
import { ApiError, db, query } from "@/lib/server/db.ts";
import { body, guard, json, password, str } from "@/lib/server/http.ts";
import { phoneOf } from "@/lib/server/phone.ts";
import { publicConfig } from "@/lib/server/catalog.ts";
import { getMe } from "@/lib/server/me.ts";
import { cookies } from "next/headers";

const mediaId = (v: unknown) => { const s = str(v, 12); if (!/^[a-f0-9]{12}$/.test(s)) throw new ApiError(400, "invalid_media"); return s; };
const id = (v: unknown) => { const s = str(v, 36); if (!/^[0-9a-f-]{36}$/.test(s)) throw new ApiError(400, "invalid_id"); return s; };
const SAVE = `insert into progress (user_id,media_id,position) select $1,id,$3 from media where id=$2
  on conflict (user_id,media_id) do update set position=excluded.position,updated_at=now()`;

export function GET(_: Request, { params }: { params: Promise<{ action: string }> }) {
  return guard(async () => {
    if ((await params).action !== "state") throw new ApiError(404, "not_found");
    const [me, config] = await Promise.all([getMe(), publicConfig()]);
    if (me.user) await renewSession();
    return json({ ...me, config });
  });
}
export function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  return guard(async () => {
    const { action } = await params;
    const b = await body(req);
    const u = await requireUser();
    const own = async (pid: string) => { if (!(await query("select 1 from playlists where id=$1 and user_id=$2", [pid, u.id])).length) throw new ApiError(404, "not_found"); };
    switch (action) {
      case "favorite":
        if (b.on) await query("insert into favorites (user_id,media_id) select $1,id from media where id=$2 on conflict do nothing", [u.id, mediaId(b.media)]);
        else await query("delete from favorites where user_id=$1 and media_id=$2", [u.id, mediaId(b.media)]);
        break;
      case "progress":
        await query(SAVE, [u.id, mediaId(b.media), Math.max(0, Math.min(200000, Math.floor(Number(b.position) || 0)))]);
        break;
      case "history-clear": await query("delete from progress where user_id=$1", [u.id]); break;
      case "merge": // rattache au compte ce qui avait été enregistré sur l'appareil
        await (await db()).tx(async (q) => {
          for (const m of (Array.isArray(b.favorites) ? b.favorites : []).slice(0, 300)) await q("insert into favorites (user_id,media_id) select $1,id from media where id=$2 on conflict do nothing", [u.id, mediaId(m)]);
          for (const p of (Array.isArray(b.progress) ? b.progress : []).slice(0, 200))
            await q("insert into progress (user_id,media_id,position) select $1,id,$3 from media where id=$2 on conflict do nothing", [u.id, mediaId(p?.id), Math.max(0, Math.floor(Number(p?.position) || 0))]);
          for (const p of (Array.isArray(b.playlists) ? b.playlists : []).slice(0, 50)) {
            const pid = uuid();
            await q("insert into playlists (id,user_id,title) values ($1,$2,$3)", [pid, u.id, str(p?.title, 80)]);
            for (const [i, m] of (Array.isArray(p?.items) ? p.items : []).slice(0, 500).entries()) await q("insert into playlist_items (playlist_id,media_id,sort) select $1,id,$3 from media where id=$2 on conflict do nothing", [pid, mediaId(m), i]);
          }
        });
        break;
      case "playlist-create": {
        await limit("playlist", 60, 3600, u.id);
        const pid = uuid();
        await query("insert into playlists (id,user_id,title) values ($1,$2,$3)", [pid, u.id, str(b.title, 80, "invalid_title")]);
        if (b.media) await query("insert into playlist_items (playlist_id,media_id,sort) select $1,id,0 from media where id=$2", [pid, mediaId(b.media)]);
        return json({ ok: true, id: pid });
      }
      case "playlist-rename": await query("update playlists set title=$3,updated_at=now() where id=$1 and user_id=$2", [id(b.id), u.id, str(b.title, 80, "invalid_title")]); break;
      case "playlist-delete": await query("delete from playlists where id=$1 and user_id=$2", [id(b.id), u.id]); break;
      case "playlist-items": {
        const pid = id(b.id);
        await own(pid);
        const items = [...new Set((Array.isArray(b.items) ? b.items : []).slice(0, 1000).map(mediaId))];
        await (await db()).tx(async (q) => {
          await q("delete from playlist_items where playlist_id=$1", [pid]);
          for (const [i, m] of items.entries()) await q("insert into playlist_items (playlist_id,media_id,sort) select $1,id,$3 from media where id=$2", [pid, m, i]);
          await q("update playlists set updated_at=now() where id=$1", [pid]);
        });
        break;
      }
      case "profile": {
        const first = str(b.first, 60, "invalid_name", 2), last = str(b.last, 60, "invalid_name", 2);
        if (!b.phone && !u.email) throw new ApiError(400, "invalid_phone"); // le numéro sert à se connecter
        const p = b.phone ? phoneOf(b.phone, b.country) : { tel: null, country: null };
        if (p.tel && (await query("select 1 from users where phone=$1 and id<>$2", [p.tel, u.id])).length) throw new ApiError(409, "phone_taken");
        await query("update users set name=$2,first_name=$3,last_name=$4,phone=$5,country=$6 where id=$1", [u.id, `${first} ${last}`, first, last, p.tel, p.country]);
        break;
      }
      case "password": {
        await limit("password", 8, 900, u.id);
        const [r] = await query<{ password_hash: string }>("select password_hash from users where id=$1", [u.id]);
        if (!(await verifyPassword(String(b.current ?? ""), r.password_hash))) throw new ApiError(401, "bad_credentials");
        await query("update users set password_hash=$2 where id=$1", [u.id, await hashPassword(password(b.password, u.role === "admin"))]);
        const t = (await cookies()).get(COOKIE.member)?.value ?? "";
        await query("delete from sessions where user_id=$1 and token_hash<>$2", [u.id, sha(t)]);
        break;
      }
      case "notices-read":
        await query("insert into notification_reads (user_id,notification_id) select $1,id from notifications where user_id=$1 or user_id is null on conflict do nothing", [u.id]);
        break;
      case "logout": await closeSession("member"); break;
      default: throw new ApiError(404, "not_found");
    }
    return json({ ok: true });
  });
}
