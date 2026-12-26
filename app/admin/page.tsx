import { Admin, AdminLogin } from "@/components/admin.tsx";
import { currentUser } from "@/lib/server/auth.ts";
import { hasDatabase } from "@/lib/server/db.ts";
export const dynamic = "force-dynamic";
export default async function Page() {
  const u = await currentUser("admin");
  return u?.role === "admin" ? <Admin name={u.name} /> : <AdminLogin ready={hasDatabase()} />;
}
