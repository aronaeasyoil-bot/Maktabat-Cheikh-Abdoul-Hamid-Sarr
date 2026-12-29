import "server-only";
import { currentUser, subscriptionEnd, type User } from "./auth.ts";
import { hasDatabase, query } from "./db.ts";

export type Playlist = { id: string; title: string; items: string[] };
export type Payment = { id: string; method: string; amount: number; status: string; reference: string | null; created_at: string };
export type Notice = { id: string; title: string; body: string; link: string | null; created_at: string; read: boolean };
export type Me = {
  accounts: boolean; /** Inscrit ou administrateur : peut voir le contenu. */ access: boolean; /** Écoute complète sans abonnement : administrateur ou accès offert. */ full: boolean; user: Omit<User, "role" | "full_access"> | null; premiumUntil: string | null; favorites: string[];
  progress: { id: string; position: number; at: string }[]; playlists: Playlist[]; payments: Payment[]; notices: Notice[];
};

export async function getMe(): Promise<Me> {
  const [u, admin] = await Promise.all([currentUser(), currentUser("admin")]);
  const base: Me = { accounts: hasDatabase(), access: Boolean(u ?? admin), full: Boolean(admin || u?.role === "admin" || u?.full_access), user: null, premiumUntil: null, favorites: [], progress: [], playlists: [], payments: [], notices: [] };
  if (!u) return base;
  const [premiumUntil, fav, progress, playlists, payments, notices] = await Promise.all([
    subscriptionEnd(u.id),
    query<{ media_id: string }>("select media_id from favorites where user_id=$1 order by created_at desc", [u.id]),
    query<{ id: string; position: number; at: string }>("select media_id as id,position,updated_at as at from progress where user_id=$1 order by updated_at desc limit 200", [u.id]),
    query<Playlist>(`select p.id,p.title,coalesce(json_agg(i.media_id order by i.sort) filter (where i.media_id is not null),'[]') as items
      from playlists p left join playlist_items i on i.playlist_id=p.id where p.user_id=$1 group by p.id order by p.updated_at desc`, [u.id]),
    query<Payment>("select id,method,amount,status,reference,created_at from payments where user_id=$1 order by created_at desc limit 50", [u.id]),
    query<Notice>(`select n.id,n.title,n.body,n.link,n.created_at,(r.user_id is not null) as read from notifications n
      left join notification_reads r on r.notification_id=n.id and r.user_id=$1
      where n.user_id=$1 or (n.user_id is null and n.created_at>=$2) order by n.created_at desc limit 40`, [u.id, u.created_at]),
  ]);
  const { role: _role, full_access: _full, ...user } = u;
  return JSON.parse(JSON.stringify({ ...base, user, premiumUntil, favorites: fav.map((f) => f.media_id), progress, playlists, payments, notices }));
}
