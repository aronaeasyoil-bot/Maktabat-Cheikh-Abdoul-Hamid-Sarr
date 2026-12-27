import { ApiError, query } from "@/lib/server/db.ts";
import { currentUser } from "@/lib/server/auth.ts";
import { guard } from "@/lib/server/http.ts";

export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => guard(async () => {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new ApiError(404, "not_found");
  const [f] = await query<{ mime: string; data: Uint8Array }>("select mime,data from files where id=$1", [id]);
  if (!f) throw new ApiError(404, "not_found");
  const pdf = f.mime === "application/pdf"; // les livres sont réservés aux inscrits, les pochettes sont libres
  if (pdf && !(await currentUser()) && !(await currentUser("admin"))) throw new ApiError(401, "login_required");
  return new Response(new Uint8Array(f.data), { headers: { "content-type": f.mime, "cache-control": pdf ? "private, no-store" : "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", ...(f.mime === "application/pdf" ? {} : { "content-security-policy": "default-src 'none'; sandbox" }) } });
});
