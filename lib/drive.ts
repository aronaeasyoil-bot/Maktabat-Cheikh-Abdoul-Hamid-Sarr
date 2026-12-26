import { probe, type Probe } from "./probe.ts";

/** Dossier partagé d'origine ; remplaçable sans toucher au code. */
export const DRIVE_ROOT = process.env.DRIVE_ROOT_FOLDER_ID || "";
export type DriveEntry = { id: string; name: string; folder: boolean; parent: string; path: string[] };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function retry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i + 1 >= tries) throw e;
      await wait(400 * 2 ** i);
    }
  }
}
const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

async function listFolder(id: string): Promise<{ id: string; name: string; folder: boolean }[]> {
  const key = process.env.GOOGLE_API_KEY;
  if (key) {
    const out: { id: string; name: string; folder: boolean }[] = [];
    let page = "";
    do {
      const u = new URL("https://www.googleapis.com/drive/v3/files");
      u.search = new URLSearchParams({
        q: `'${id}' in parents and trashed=false`, fields: "nextPageToken,files(id,name,mimeType)",
        pageSize: "1000", supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(page ? { pageToken: page } : {}),
      }).toString();
      const r = await fetch(u, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`drive_api_${r.status}`);
      const j = (await r.json()) as { nextPageToken?: string; files: { id: string; name: string; mimeType: string }[] };
      out.push(...j.files.map((f) => ({ id: f.id, name: f.name.trim(), folder: f.mimeType === "application/vnd.google-apps.folder" })));
      page = j.nextPageToken ?? "";
    } while (page);
    return out;
  }
  // Sans clé Google : page publique du dossier partagé.
  const r = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`drive_${r.status}`);
  const html = await r.text();
  if (!html.includes("flip-entries")) throw new Error("drive_unreadable");
  return html.split('<div class="flip-entry" id="entry-').slice(1).map((p) => ({
    id: p.slice(0, p.indexOf('"')),
    name: decode(p.match(/flip-entry-title">([^<]*)/)?.[1] ?? "").trim(),
    folder: p.includes("/drive/folders/"),
  }));
}

export async function pool<T, R>(items: T[], size: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

export async function crawl(root = DRIVE_ROOT): Promise<DriveEntry[]> {
  if (!root) throw new Error("drive_root_missing");
  const out: DriveEntry[] = [];
  const seen = new Set([root]);
  let level = [{ id: root, path: [] as string[] }];
  while (level.length) {
    const lists = await pool(level, 8, (f) => retry(() => listFolder(f.id)));
    const next: typeof level = [];
    lists.forEach((l, i) => l.forEach((e) => {
      out.push({ ...e, parent: level[i].id, path: level[i].path });
      if (e.folder && !seen.has(e.id)) { seen.add(e.id); next.push({ id: e.id, path: [...level[i].path, e.name] }); }
    }));
    level = next;
  }
  return out;
}

export const driveUrl = (id: string) =>
  `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;

export async function driveSize(id: string): Promise<number> {
  return retry(async () => {
    const r = await fetch(driveUrl(id), { headers: { range: "bytes=0-0" }, signal: AbortSignal.timeout(20000) });
    await r.body?.cancel();
    const total = Number(r.headers.get("content-range")?.split("/")[1]);
    if (r.status !== 206 || !total) throw new Error(`drive_file_${r.status}`);
    return total;
  });
}

export async function probeDrive(id: string, ext: string): Promise<Probe & { bytes: number }> {
  const bytes = await driveSize(id);
  const p = await probe(ext, (s, e) => retry(async () => {
    const r = await fetch(driveUrl(id), { headers: { range: `bytes=${s}-${e}` }, signal: AbortSignal.timeout(20000) });
    if (r.status !== 206) { await r.body?.cancel(); throw new Error(`drive_file_${r.status}`); }
    return new Uint8Array(await r.arrayBuffer());
  }), bytes);
  return { ...p, bytes };
}
