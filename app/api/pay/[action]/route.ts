import { limit, requireUser, uuid } from "@/lib/server/auth.ts";
import { getSettings } from "@/lib/server/catalog.ts";
import { ApiError, query } from "@/lib/server/db.ts";
import { body, guard, json, siteUrl, str } from "@/lib/server/http.ts";
import { createCheckout, hasWaveApi, readCheckout, settle } from "@/lib/server/pay.ts";

export const POST = (req: Request, { params }: { params: Promise<{ action: string }> }) => guard(async () => {
  const { action } = await params;
  const b = await body(req);
  const u = await requireUser();
  const s = await getSettings();
  const amount = Number(s.price);
  if (action === "checkout") {
    if (!hasWaveApi()) throw new ApiError(503, "payment_unavailable");
    await limit("checkout", 10, 3600, u.id);
    const id = uuid();
    const w = await createCheckout(id, amount, siteUrl());
    await query("insert into payments (id,user_id,method,amount,wave_session) values ($1,$2,'wave',$3,$4)", [id, u.id, amount, w.id]);
    return json({ url: w.wave_launch_url });
  }
  if (action === "check") {
    const [p] = await query<{ status: string; wave_session: string | null }>("select status,wave_session from payments where id=$1 and user_id=$2", [str(b.id, 36), u.id]);
    if (!p) throw new ApiError(404, "not_found");
    if (p.status === "pending" && p.wave_session && hasWaveApi()) {
      await limit("check", 60, 3600, u.id);
      return json({ paid: await settle(await readCheckout(p.wave_session)) });
    }
    return json({ paid: p.status === "paid" });
  }
  if (action === "claim") { // paiement par QR marchand : vérifié à la main avant activation
    if (!s.waveQr && !s.wavePhone) throw new ApiError(503, "payment_unavailable");
    await limit("claim", 6, 86400, u.id);
    const ref = str(b.reference, 40, "invalid_reference", 6).toUpperCase();
    if (!/^[A-Z0-9_-]+$/.test(ref)) throw new ApiError(400, "invalid_reference");
    const [row] = await query("insert into payments (id,user_id,method,amount,reference) values ($1,$2,'wave-qr',$3,$4) on conflict do nothing returning id", [uuid(), u.id, amount, ref]);
    if (!row) throw new ApiError(409, "reference_used");
    return json({ ok: true });
  }
  throw new ApiError(404, "not_found");
});
