import { settle, verifyWave } from "@/lib/server/pay.ts";
import { ApiError } from "@/lib/server/db.ts";
import { guard, json } from "@/lib/server/http.ts";

export const POST = (req: Request) => guard(async () => {
  const secret = process.env.WAVE_WEBHOOK_SECRET;
  if (!secret) throw new ApiError(503, "payment_unavailable");
  const raw = await req.text();
  if (!verifyWave(req.headers.get("wave-signature"), raw, secret)) throw new ApiError(401, "bad_signature");
  const event = JSON.parse(raw);
  if (event?.type === "checkout.session.completed") await settle(event.data);
  return json({ ok: true });
});
