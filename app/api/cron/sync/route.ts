import { ApiError } from "@/lib/server/db.ts";
import { guard, json } from "@/lib/server/http.ts";
import { syncDrive } from "@/lib/server/sync.ts";

export const maxDuration = 60;
export const GET = (req: Request) => guard(async () => {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) throw new ApiError(401, "unauthorized");
  return json(await syncDrive());
});
