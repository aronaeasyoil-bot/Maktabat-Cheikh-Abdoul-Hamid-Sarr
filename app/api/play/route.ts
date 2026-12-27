import { currentUser, limit } from "@/lib/server/auth.ts";
import { ApiError, hasDatabase, query } from "@/lib/server/db.ts";
import { body, guard, json } from "@/lib/server/http.ts";

/** Compte une écoute réelle (au moins 20 secondes lues), au plus une par contenu, par personne et par heure. */
export const POST = (req: Request) => guard(async () => {
  const b = await body(req);
  if (typeof b.media !== "string" || !/^[a-f0-9]{12}$/.test(b.media)) throw new ApiError(400, "invalid_media");
  if (!hasDatabase()) return json({ ok: true, counted: false });
  const u = await currentUser();
  if (!u) return json({ ok: true, counted: false }); // les écoutes comptées sont celles des inscrits
  await limit("play", 20000, 3600);
  try { await limit(`play:${b.media}`, 1, 3600, u.id); } catch { return json({ ok: true, counted: false }); }
  await query("insert into plays (media_id,user_id) select id,$2 from media where id=$1", [b.media, u.id]);
  return json({ ok: true, counted: true });
});
