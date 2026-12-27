import { closeSession, hashPassword, limit, newToken, openSession, rememberDevice, sha, uuid, verifyPassword } from "@/lib/server/auth.ts";
import { ApiError, db, query } from "@/lib/server/db.ts";
import { body, email, guard, json, password, siteUrl, str } from "@/lib/server/http.ts";
import { phoneOf } from "@/lib/server/phone.ts";
import { hasMail, sendMail } from "@/lib/server/mail.ts";

type Found = { id: string; name: string; password_hash: string; role: string; disabled: boolean };
const find = async (key: string) => (await query<Found>(`select id,name,password_hash,role,disabled from users where ${key.startsWith("+") ? "phone" : "email"}=$1`, [key]))[0];

export function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  return guard(async () => {
    const { action } = await params;
    const b = await body(req);
    if (action === "logout" || action === "admin-logout") {
      await closeSession(action === "logout" ? "member" : "admin");
      return json({ ok: true });
    }
    // Plafonds par adresse IP larges : les opérateurs mobiles partagent une IP entre de nombreux clients.
    if (action === "signup") {
      await limit("signup", 600, 3600);
      const first = str(b.first, 60, "invalid_name", 2), last = str(b.last, 60, "invalid_name", 2), { tel, country } = phoneOf(b.phone, b.country), hash = await hashPassword(password(b.password));
      const id = uuid();
      const [row] = await query("insert into users (id,name,first_name,last_name,phone,country,password_hash,locale) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing returning id",
        [id, `${first} ${last}`, first, last, tel, country, hash, ["fr", "ar", "en", "wo"].includes(b.locale) ? b.locale : "fr"]);
      if (!row) throw new ApiError(409, "phone_taken");
      await openSession(id, "member");
      await rememberDevice(tel, country);
      return json({ ok: true });
    }
    if (action === "login" || action === "admin-login") {
      const phone = action === "login" && b.phone ? phoneOf(b.phone, b.country) : null, mail = phone?.tel ?? email(b.email);
      await limit(action, 600, 900);
      await limit(action, 8, 900, mail);
      const u = await find(mail);
      const ok = await verifyPassword(typeof b.password === "string" ? b.password.slice(0, 200) : "", u?.password_hash);
      if (!ok || u.disabled || (action === "admin-login" && u.role !== "admin")) throw new ApiError(401, "bad_credentials");
      await openSession(u.id, action === "login" ? "member" : "admin");
      if (phone) await rememberDevice(phone.tel, phone.country);
      return json({ ok: true });
    }
    if (action === "forgot") {
      if (!hasMail()) throw new ApiError(503, "mail_unavailable");
      const mail = email(b.email);
      await limit("forgot", 40, 3600);
      await limit("forgot", 3, 3600, mail);
      const u = await find(mail);
      if (u && !u.disabled) {
        const token = newToken();
        await query("insert into password_resets (token_hash,user_id,expires_at) values ($1,$2,now()+interval '1 hour')", [sha(token), u.id]);
        await sendMail(mail, "Réinitialiser votre mot de passe", "Nouveau mot de passe", "Ce lien est valable une heure. Si vous n'avez rien demandé, ignorez ce message.", { label: "Choisir un mot de passe", url: `${siteUrl()}/reinitialiser#${token}` });
      }
      return json({ ok: true }); // réponse identique que le compte existe ou non
    }
    if (action === "reset") {
      await limit("reset", 60, 3600);
      const token = str(b.token, 100), hash = await hashPassword(password(b.password));
      await (await db()).tx(async (q) => {
        const [r] = await q<{ user_id: string }>("update password_resets set used_at=now() where token_hash=$1 and used_at is null and expires_at>now() returning user_id", [sha(token)]);
        if (!r) throw new ApiError(400, "invalid_token");
        const [u] = await q<{ role: string }>("select role from users where id=$1", [r.user_id]);
        password(b.password, u.role === "admin");
        await q("update users set password_hash=$2 where id=$1", [r.user_id, hash]);
        await q("delete from sessions where user_id=$1", [r.user_id]);
      });
      return json({ ok: true });
    }
    throw new ApiError(404, "not_found");
  });
}
