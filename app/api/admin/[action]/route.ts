import { newToken, requireAdmin, sha, uuid } from "@/lib/server/auth.ts";
import { getSettings, refreshCatalog } from "@/lib/server/catalog.ts";
import { ApiError, db, query } from "@/lib/server/db.ts";
import { body, email, guard, json, opt, safeUrl, sameOrigin, siteUrl, str } from "@/lib/server/http.ts";
import { hasMail } from "@/lib/server/mail.ts";
import { activate, hasWaveApi } from "@/lib/server/pay.ts";
import { phoneOf } from "@/lib/server/phone.ts";
import { hasR2 } from "@/lib/server/r2.ts";
import { syncDrive } from "@/lib/server/sync.ts";
import { CATEGORIES, slug } from "@/lib/titles.ts";

export const maxDuration = 60;
type Ctx = { params: Promise<{ action: string }> };
const cat = (v: unknown) => { if (!CATEGORIES.includes(v as never)) throw new ApiError(400, "invalid_category"); return v as string; };
const int = (v: unknown, max = 1e6) => { const n = Math.floor(Number(v)); if (!Number.isFinite(n) || n < 0 || n > max) throw new ApiError(400, "invalid_number"); return n; };
const uid = (v: unknown) => { const s = str(v, 36); if (!/^[0-9a-f-]{36}$/.test(s)) throw new ApiError(400, "invalid_id"); return s; };
const COVER = "/assets/images/photo-1.jpg";

export const GET = (_: Request, { params }: Ctx) => guard(async () => {
  await requireAdmin();
  switch ((await params).action) {
    case "overview": {
      const [[n], top, days, runs] = await Promise.all([
        query(`select (select count(*)::int from users where role='member') as members,
          (select count(distinct user_id)::int from subscriptions where not cancelled and starts_at<=now() and ends_at>now()) as subscribers,
          (select count(*)::int from plays) as plays, (select count(*)::int from plays where played_at>now()-interval '7 days') as week,
          (select count(*)::int from payments where status='pending' and method='wave-qr') as pending,
          (select coalesce(sum(amount),0)::int from payments where status='paid') as revenue,
          (select count(*)::int from media where status='ready' and not missing) as ready, (select count(*)::int from media where status='convert') as convert,
          (select count(*)::int from media where missing) as missing`),
        query("select m.title,count(*)::int as plays from plays p join media m on m.id=p.media_id group by m.id order by plays desc limit 10"),
        query(`select to_char(d,'YYYY-MM-DD') as day,(select count(*)::int from plays where played_at>=d and played_at<d+interval '1 day') as plays
          from generate_series(date_trunc('day',now())-interval '13 days',date_trunc('day',now()),interval '1 day') d order by d`),
        query("select * from sync_runs order by id desc limit 5"),
      ]);
      return json({ ...n, top, days, runs, services: { mail: hasMail(), wave: hasWaveApi(), storage: hasR2(), drive: Boolean(process.env.DRIVE_ROOT_FOLDER_ID), cron: Boolean(process.env.CRON_SECRET) } });
    }
    case "content": return json({
      media: await query(`select id,kind,title,collection_id as collection,part,category,sort,duration,cover,status,featured,missing,description,ext from media order by collection_id,sort,title`),
      collections: await query("select id,title,category,cover,sort,description,hidden,premium from collections order by sort"),
      files: await query("select id,name,mime from files order by created_at desc limit 200"),
    });
    case "users": return json({ users: await query(`select u.id,u.email,u.name,u.first_name,u.last_name,u.phone,u.country,u.role,u.disabled,u.full_access,u.created_at,coalesce(p.n,0) as plays,p.last,
      (select max(ends_at) from subscriptions s where s.user_id=u.id and not cancelled and ends_at>now()) as until
      from users u left join (select user_id,count(*)::int as n,max(played_at) as last from plays where user_id is not null group by user_id) p on p.user_id=u.id order by u.created_at desc limit 10000`),
      guests: (await query("select count(*)::int as n from plays where user_id is null"))[0].n });
    case "payments": return json({ payments: await query(`select p.*,coalesce(u.phone,u.email) as email,u.name from payments p join users u on u.id=p.user_id order by (p.status='pending') desc,p.created_at desc limit 500`) });
    case "documents": return json({ documents: await query("select * from documents order by created_at desc") });
    case "playlists": return json({ playlists: await query(`select p.id,p.title,p.published,coalesce(json_agg(i.media_id order by i.sort) filter (where i.media_id is not null),'[]') as items
      from playlists p left join playlist_items i on i.playlist_id=p.id where p.user_id is null group by p.id order by p.updated_at desc`) });
    case "settings": return json({ settings: await getSettings() });
    default: throw new ApiError(404, "not_found");
  }
});

export const POST = (req: Request, { params }: Ctx) => guard(async () => {
  const { action } = await params;
  const admin = await requireAdmin();
  if (action === "upload") {
    sameOrigin(req);
    const f = (await req.formData()).get("file");
    if (!(f instanceof File) || !f.size) throw new ApiError(400, "invalid_file");
    if (f.size > 4_000_000) throw new ApiError(413, "file_too_large");
    const data = Buffer.from(await f.arrayBuffer());
    const head = data.subarray(0, 12).toString("latin1");
    const mime = head.startsWith("%PDF-") ? "application/pdf" : head.startsWith("\xff\xd8\xff") ? "image/jpeg" : head.startsWith("\x89PNG") ? "image/png" : head.startsWith("RIFF") && head.endsWith("WEBP") ? "image/webp" : null;
    if (!mime) throw new ApiError(415, "unsupported_file");
    const id = uuid();
    await query("insert into files (id,name,mime,data) values ($1,$2,$3,$4)", [id, f.name.slice(0, 120), mime, data]);
    return json({ url: `/api/files/${id}`, mime });
  }
  const b = await body(req);
  switch (action) {
    case "media-save":
      await query(`update media set title=$2,collection_id=$3,category=$4,sort=$5,cover=$6,featured=$7,description=$8,part=$10,
        status=case when status='convert' then status when $9 then 'hidden' else 'ready' end where id=$1`,
        [str(b.id, 12), str(b.title, 160), str(b.collection, 120), cat(b.category), int(b.sort), safeUrl(b.cover) ?? COVER, Boolean(b.featured), opt(b.description, 2000), Boolean(b.hidden), opt(b.part, 120) ?? ""]);
      break;
    case "collection-save":
      await query(`insert into collections (id,title,category,sort,cover,description,hidden,premium) values ($1,$2,$3,$4,$5,$6,$7,$8)
        on conflict (id) do update set title=$2,category=$3,sort=$4,cover=$5,description=$6,hidden=$7,premium=$8`,
        [b.id ? str(b.id, 120) : `${slug(str(b.title, 160))}-${uuid().slice(0, 4)}`, str(b.title, 160), cat(b.category), int(b.sort), safeUrl(b.cover) ?? COVER, opt(b.description, 2000), Boolean(b.hidden), Boolean(b.premium)]);
      if (b.id && b.applyCategory) await query("update media set category=$2 where collection_id=$1", [b.id, b.category]);
      break;
    case "user-save": {
      const id = uid(b.id);
      if (id === admin.id) throw new ApiError(400, "own_account");
      await query("update users set disabled=$2 where id=$1", [id, Boolean(b.disabled)]);
      if (b.disabled) await query("delete from sessions where user_id=$1", [id]);
      break;
    }
    case "user-access": await query("update users set full_access=$2 where id=$1 and role<>'admin'", [uid(b.id), Boolean(b.full)]); break;
    case "subscription-cancel": await query("update subscriptions set cancelled=true where user_id=$1 and ends_at>now()", [uid(b.user)]); break;
    case "payment-approve":
      if (!(await activate(uid(b.id), admin.id))) throw new ApiError(409, "already_processed");
      break;
    case "payment-reject": {
      const [p] = await query<{ user_id: string }>("update payments set status='rejected',verified_at=now(),verified_by=$2,note=$3 where id=$1 and status='pending' returning user_id", [uid(b.id), admin.id, opt(b.note, 300)]);
      if (!p) throw new ApiError(409, "already_processed");
      await query("insert into notifications (id,user_id,title,body,link) values ($1,$2,'Paiement non confirmé',$3,'/abonnement')", [uuid(), p.user_id, opt(b.note, 300) ?? "La référence Wave transmise n'a pas pu être vérifiée."]);
      break;
    }
    case "document-save": {
      if (!["article", "livre", "pdf"].includes(b.kind)) throw new ApiError(400, "invalid_kind");
      const v = [b.id ? uid(b.id) : uuid(), b.kind, str(b.title, 200), opt(b.author, 120), opt(b.summary, 600), opt(b.body, 100_000), safeUrl(b.file_url), safeUrl(b.cover), Boolean(b.published)];
      if (!v[5] && !v[6]) throw new ApiError(400, "document_empty");
      await query(`insert into documents (id,kind,title,author,summary,body,file_url,cover,published) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        on conflict (id) do update set kind=$2,title=$3,author=$4,summary=$5,body=$6,file_url=$7,cover=$8,published=$9`, v);
      break;
    }
    case "document-delete": await query("delete from documents where id=$1", [uid(b.id)]); break;
    case "playlist-save": {
      const id = b.id ? uid(b.id) : uuid();
      const items = [...new Set((Array.isArray(b.items) ? b.items : []).slice(0, 500).map((x: unknown) => str(x, 12)))];
      await (await db()).tx(async (q) => {
        await q("insert into playlists (id,user_id,title,published) values ($1,null,$2,$3) on conflict (id) do update set title=$2,published=$3,updated_at=now() where playlists.user_id is null", [id, str(b.title, 80), Boolean(b.published)]);
        if (!(await q("select 1 from playlists where id=$1 and user_id is null", [id])).length) throw new ApiError(404, "not_found");
        await q("delete from playlist_items where playlist_id=$1", [id]);
        for (const [i, m] of items.entries()) await q("insert into playlist_items (playlist_id,media_id,sort) select $1,id,$3 from media where id=$2", [id, m, i]);
      });
      break;
    }
    case "playlist-delete": await query("delete from playlists where id=$1 and user_id is null", [uid(b.id)]); break;
    case "notify": await query("insert into notifications (id,user_id,title,body,link) values ($1,null,$2,$3,$4)", [uuid(), str(b.title, 120), str(b.body, 600), safeUrl(b.link)]); break;
    case "user-plays": return json({ plays: await query(`select m.title,c.title as folder,count(*)::int as n,max(p.played_at) as last from plays p join media m on m.id=p.media_id join collections c on c.id=m.collection_id
      where p.user_id=$1 group by m.id,c.id order by last desc limit 100`, [uid(b.id)]) });
    case "user-reset": { // sans e-mail ni SMS : l'administrateur transmet lui-même ce lien à usage unique
      const [u] = await query<{ id: string }>("select id from users where id=$1 and role<>'admin' and not disabled", [uid(b.id)]);
      if (!u) throw new ApiError(404, "not_found");
      const token = newToken();
      await query("insert into password_resets (token_hash,user_id,expires_at) values ($1,$2,now()+interval '1 hour')", [sha(token), u.id]);
      return json({ url: `${siteUrl()}/reinitialiser#${token}` });
    }
    case "settings-save": {
      const s = { price: String(int(b.price, 100000)), supportEmail: email(b.supportEmail), whatsapp: opt(b.whatsapp, 30) ? phoneOf(b.whatsapp, "SN").show : "", waveQr: safeUrl(b.waveQr) ?? "", wavePhone: opt(b.wavePhone, 30) ?? "", dailyAudio: opt(b.dailyAudio, 12) ?? "", dailyVideo: opt(b.dailyVideo, 12) ?? "", openAccess: b.openAccess ? "1" : "", freeMinute: b.freeMinute ? "1" : "" };
      if (Number(s.price) < 1) throw new ApiError(400, "invalid_number");
      for (const [k, v] of Object.entries(s)) await query("insert into settings (key,value) values ($1,$2) on conflict (key) do update set value=excluded.value", [k, v]);
      break;
    }
    case "sync": return json(await syncDrive());
    default: throw new ApiError(404, "not_found");
  }
  refreshCatalog();
  return json({ ok: true });
});
