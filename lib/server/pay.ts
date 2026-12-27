import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { uuid } from "./auth.ts";
import { ApiError, db } from "./db.ts";
import { sendMail } from "./mail.ts";

export const hasWaveApi = () => Boolean(process.env.WAVE_API_KEY && process.env.WAVE_WEBHOOK_SECRET);
type WaveSession = { id: string; amount: string; currency: string; payment_status: string; checkout_status: string; client_reference?: string; transaction_id?: string; wave_launch_url: string };

async function wave<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${process.env.WAVE_API_BASE || "https://api.wave.com"}${path}`, {
    ...init, headers: { authorization: `Bearer ${process.env.WAVE_API_KEY}`, "content-type": "application/json" }, signal: AbortSignal.timeout(10000), cache: "no-store",
  });
  if (!r.ok) { console.error("wave_error", r.status); throw new ApiError(502, "wave_error"); }
  return r.json() as Promise<T>;
}
export const createCheckout = (paymentId: string, amount: number, base: string) =>
  wave<WaveSession>("/v1/checkout/sessions", {
    method: "POST",
    body: JSON.stringify({ amount: String(amount), currency: "XOF", client_reference: paymentId, success_url: `${base}/abonnement?paiement=${paymentId}`, error_url: `${base}/abonnement?erreur=1` }),
  });
export const readCheckout = (id: string) => wave<WaveSession>(`/v1/checkout/sessions/${encodeURIComponent(id)}`);

/** Signature officielle Wave : HMAC-SHA256(horodatage + corps brut), valable 5 minutes. */
export function verifyWave(header: string | null, raw: string, secret: string, now = Date.now()): boolean {
  const parts = (header ?? "").split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  if (!t || !/^\d+$/.test(t) || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const mine = createHmac("sha256", secret).update(t + raw).digest();
  return parts.some(([k, v]) => k === "v1" && /^[0-9a-f]{64}$/i.test(v ?? "") && timingSafeEqual(Buffer.from(v, "hex"), mine));
}

/** Seul point d'activation d'un abonnement ; un paiement ne peut l'ouvrir qu'une fois. */
export async function activate(paymentId: string, by: string | null, tx?: string) {
  const done = await (await db()).tx(async (q) => {
    const [p] = await q<{ user_id: string }>(
      "update payments set status='paid',verified_at=now(),verified_by=$2,reference=coalesce($3,reference) where id=$1 and status='pending' returning user_id", [paymentId, by, tx ?? null]);
    if (!p) return null;
    const [u] = await q<{ email: string | null }>("select email from users where id=$1 for update", [p.user_id]);
    const [s] = await q<{ ends_at: Date | string }>(
      `with b as (select greatest(now(), coalesce((select max(ends_at) from subscriptions where user_id=$2 and not cancelled), now())) as d)
       insert into subscriptions (id,user_id,payment_id,starts_at,ends_at) select $1,$2,$3,case when d<=now() then now() else d end,d+interval '1 month' from b returning ends_at`,
      [uuid(), p.user_id, paymentId]);
    const until = new Date(s.ends_at).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Africa/Dakar" });
    await q("insert into notifications (id,user_id,title,body,link) values ($1,$2,$3,$4,$5)", [uuid(), p.user_id, "Abonnement activé", `Votre paiement est vérifié. Accès complet jusqu'au ${until}.`, "/abonnement"]);
    return { email: u.email, until };
  });
  if (done?.email) await sendMail(done.email, "Abonnement Majalis Hamidiya activé", "Merci, votre abonnement est actif", `Vous avez accès à tous les audios et vidéos jusqu'au ${done.until}.`);
  return Boolean(done);
}

export async function settle(s: WaveSession) {
  if (s.payment_status !== "succeeded" || s.checkout_status !== "complete") return false;
  const [p] = await (await db()).query<{ id: string; amount: number }>("select id,amount from payments where wave_session=$1", [s.id]);
  if (!p || s.currency !== "XOF" || Number(s.amount) !== p.amount) { console.error("wave_mismatch"); return false; }
  return activate(p.id, null, s.transaction_id);
}
