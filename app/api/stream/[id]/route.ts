import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { currentUser, hasFullAccess, limit } from "@/lib/server/auth.ts";
import { getSettings, getSource } from "@/lib/server/catalog.ts";
import { ApiError } from "@/lib/server/db.ts";
import { guard } from "@/lib/server/http.ts";
import { presign } from "@/lib/server/r2.ts";
import { driveUrl } from "@/lib/drive.ts";

export const maxDuration = 60;
/** Chaque réponse est courte : le navigateur redemande la suite, l'accès est donc revérifié en continu. */
const CHUNK = 3 * 1024 * 1024;

/** Les inscrits écoutent tout, sauf les collections premium, réservées à l'administrateur, aux accès offerts et aux abonnés. Répond faux si seule la première minute est permise. */
async function allowed(id: string, premium: boolean): Promise<boolean> {
  if (await currentUser("admin")) return true;
  const u = await currentUser();
  if (!u) throw new ApiError(401, "login_required");
  // Au plus 60 contenus différents par heure : largement assez pour écouter, pas pour aspirer la bibliothèque.
  if ((await limit(`stream:${id}`, 1e9, 3600, u.id)) === 1) await limit("stream-new", 60, 3600, u.id);
  if (!premium) return true;
  const s = await getSettings(); // phase d'essai et minute gratuite se règlent dans l'administration
  if (s.openAccess === "1" || (await hasFullAccess(u))) return true;
  if (s.freeMinute !== "1") throw new ApiError(403, "premium_required");
  return false;
}

export function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const { id } = await params;
    // Un lecteur demande toujours une plage d'octets ; un onglet, un cadre ou « Enregistrer sous » non.
    if (!req.headers.has("range") || /^(document|iframe|frame|embed|object|image)$/.test(req.headers.get("sec-fetch-dest") ?? "")) throw new ApiError(403, "player_only");
    const src = /^[a-f0-9]{12}$/.test(id) ? await getSource(id) : null;
    if (!src) throw new ApiError(404, "not_found");
    const full = await allowed(id, src.premium);
    // Lien signé qui expire peu après la durée du contenu : inutile de le partager.
    if (full && src.ref.startsWith("r2:"))
      return new Response(null, { status: 302, headers: { location: presign("GET", src.ref.slice(3), Math.min(6 * 3600, Math.ceil(src.duration * 1.5) + 1800)), "cache-control": "no-store" } });

    // Sans abonnement, seuls les octets de la première minute existent pour le client.
    const total = !full && src.previewMode === "cut" ? src.preview[0][1] + 1 : src.bytes;
    const windows = full ? [[0, src.bytes - 1]] : src.preview;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "bytes=0-");
    if (!m || (!m[1] && !m[2])) throw new ApiError(416, "bad_range");
    let start = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
    let end = m[1] && m[2] ? Number(m[2]) : total - 1;
    if (start >= total || end < start)
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    const w = windows.find(([a, b]) => start >= a && start <= b);
    if (!w) throw new ApiError(403, "premium_required");
    end = Math.min(end, w[1], total - 1, start + CHUNK - 1);

    let stream: ReadableStream | null;
    if (src.ref.startsWith("local:")) {
      const name = src.ref.slice(6);
      if (!/^[a-z0-9-]+$/.test(name)) throw new ApiError(404, "not_found");
      stream = Readable.toWeb(createReadStream(path.join(process.cwd(), "assets", "videos", `${name}.mp4`), { start, end })) as ReadableStream;
    } else {
      const url = src.ref.startsWith("r2:") ? presign("GET", src.ref.slice(3), 300) : driveUrl(src.ref.slice(6));
      const r = await fetch(url, { headers: { range: `bytes=${start}-${end}` }, signal: req.signal, cache: "no-store" });
      if (r.status !== 206) { await r.body?.cancel(); console.error("source_error", id, r.status); throw new ApiError(502, "source_unavailable"); }
      stream = r.body;
    }
    return new Response(stream, {
      status: 206,
      headers: {
        "content-type": src.mime, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${total}`,
        "accept-ranges": "bytes", "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline",
      },
    });
  });
}
