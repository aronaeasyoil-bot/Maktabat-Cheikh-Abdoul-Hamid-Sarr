import "server-only";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { ApiError, hasDatabase, query } from "./db.ts";

export type User = { id: string; email: string | null; name: string; first_name: string | null; last_name: string | null; phone: string | null; country: string | null; role: string; locale: string; full_access: boolean; created_at: string };
const DAY = 86400_000;
export const COOKIE = { member: "mk_session", admin: "mk_admin" } as const;
type Kind = keyof typeof COOKIE;

const derive = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((ok, ko) => scrypt(pw.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k))));
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64url")}$${(await derive(pw, salt)).toString("base64url")}`;
}
const DUMMY = `scrypt$${"A".repeat(22)}$${"A".repeat(43)}`;
export async function verifyPassword(pw: string, stored: string | undefined) {
  const [, salt, hash] = (stored ?? DUMMY).split("$");
  const ok = timingSafeEqual(await derive(pw, Buffer.from(salt, "base64url")), Buffer.from(hash, "base64url"));
  return ok && Boolean(stored);
}
export const sha = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const uuid = () => randomUUID();

export async function openSession(userId: string, kind: Kind) {
  const token = newToken();
  const ttl = kind === "admin" ? DAY / 3 : 60 * DAY;
  await query("insert into sessions (token_hash,user_id,kind,expires_at) values ($1,$2,$3,$4)", [sha(token), userId, kind, new Date(Date.now() + ttl)]);
  (await cookies()).set(COOKIE[kind], token, {
    httpOnly: true, sameSite: kind === "admin" ? "strict" : "lax", secure: process.env.NODE_ENV === "production" && !process.env.MAKTABAT_PGLITE_DIR, path: "/", maxAge: ttl / 1000,
  });
}
/** Appareil déjà utilisé par un inscrit : la prochaine fois, on ouvre la connexion avec son numéro. */
export async function rememberDevice(tel: string, country: string) {
  (await cookies()).set("mk_known", `${country}${tel.slice(1)}`, { sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.MAKTABAT_PGLITE_DIR, path: "/", maxAge: (400 * DAY) / 1000 });
}
/** Chaque visite prolonge la session : un auditeur régulier n'a jamais à se reconnecter. */
export async function renewSession() {
  const jar = await cookies(), token = jar.get(COOKIE.member)?.value;
  if (!token) return;
  const [r] = await query("update sessions set expires_at=$2 where token_hash=$1 and kind='member' and expires_at>now() and expires_at<now()+interval '53 days' returning token_hash", [sha(token), new Date(Date.now() + 60 * DAY)]);
  if (r) jar.set(COOKIE.member, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.MAKTABAT_PGLITE_DIR, path: "/", maxAge: (60 * DAY) / 1000 });
}
export async function closeSession(kind: Kind) {
  const jar = await cookies();
  const t = jar.get(COOKIE[kind])?.value;
  if (t) await query("delete from sessions where token_hash=$1", [sha(t)]);
  jar.delete(COOKIE[kind]);
}
export async function currentUser(kind: Kind = "member"): Promise<User | null> {
  const token = (await cookies()).get(COOKIE[kind])?.value;
  if (!token || !hasDatabase()) return null;
  const [u] = await query<User>(
    `select u.id,u.email,u.name,u.first_name,u.last_name,u.phone,u.country,u.role,u.locale,u.full_access,u.created_at from sessions s join users u on u.id=s.user_id
     where s.token_hash=$1 and s.kind=$2 and s.expires_at>now() and not u.disabled${kind === "admin" ? " and u.role='admin'" : ""}`, [sha(token), kind]);
  return u ?? null;
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) throw new ApiError(401, "login_required");
  return u;
}
export async function requireAdmin() {
  const u = await currentUser("admin");
  if (!u) throw new ApiError(401, "admin_required");
  return u;
}
export async function subscriptionEnd(userId: string): Promise<string | null> {
  const [r] = await query<{ ends_at: Date | string }>(
    "select max(ends_at) as ends_at from subscriptions where user_id=$1 and not cancelled and ends_at>now()", [userId]);
  return r?.ends_at ? new Date(r.ends_at).toISOString() : null;
}

/** Écoute complète : administrateur, accès offert par lui, ou abonnement payé et vérifié. */
export const hasFullAccess = async (u: User) => u.role === "admin" || u.full_access || Boolean(await subscriptionEnd(u.id));

/** Limite de tentatives stockée en base, donc valable sur tous les serveurs. */
export async function limit(name: string, max: number, seconds: number, extra = "") {
  const h = await headers();
  const ip = (h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const [r] = await query<{ hits: number }>(
    `insert into rate_limits (key,hits,reset_at) values ($1,1,now()+$2*interval '1 second')
     on conflict (key) do update set hits=case when rate_limits.reset_at<now() then 1 else rate_limits.hits+1 end,
       reset_at=case when rate_limits.reset_at<now() then excluded.reset_at else rate_limits.reset_at end returning hits`,
    [sha(`${name}:${extra || ip}`), seconds]);
  if (r.hits > max) throw new ApiError(429, "too_many_attempts");
  return r.hits;
}
