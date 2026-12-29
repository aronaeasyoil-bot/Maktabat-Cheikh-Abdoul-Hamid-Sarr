import { PHOTO_IDS, photo } from "./covers.ts";
import { createHash } from "node:crypto";
import type { DriveEntry } from "./drive.ts";
import { fileInfo, folderInfo, norm, slug, twinKey, type Category } from "./titles.ts";

export type Collection = { id: string; title: string; category: Category; cover: string; order: number; description?: string; /** Réservée aux abonnés, sans extrait. */ premium?: boolean };
export type MediaStatus = "ready" | "convert" | "hidden";
export type Media = {
  id: string; kind: "audio" | "video"; title: string; collection: string; category: Category; order: number;
  duration: number; bytes: number; mime: string; ext: string; cover: string; status: MediaStatus; addedAt: string;
  featured?: boolean; description?: string; part?: string;
};
/** Données strictement réservées au serveur. */
export type Source = { ref: string; preview: [number, number][]; previewMode: "cut" | "window" };

export const PHOTOS = [0, 1, 2].flatMap((frame) => PHOTO_IDS.map((n) => photo(n, frame)));
export const MIME: Record<string, string> = {
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", mp4: "video/mp4", "3gpp": "audio/mp4", "3gp": "video/3gpp",
  wma: "audio/x-ms-wma", amr: "audio/amr", wmv: "video/x-ms-wmv", avi: "video/x-msvideo", flv: "video/x-flv",
};
const VIDEO = new Set(["mp4", "3gp", "wmv", "avi", "flv"]);
export const extOf = (name: string) => name.match(/\.([a-z0-9]{2,5})$/i)?.[1].toLowerCase() ?? "";
export const isMedia = (name: string) => extOf(name) in MIME;
export const mediaId = (ref: string) => createHash("sha256").update(`maktabat:${ref}`).digest("hex").slice(0, 12);

export type Probed = { duration?: number; bytes?: number; preview?: [number, number][]; previewMode?: "cut" | "window"; hasVideo?: boolean; codecOk?: boolean; error?: string };

export function buildCatalog(entries: DriveEntry[], probes: Record<string, Probed>, addedAt: (driveId: string) => string) {
  const collections = new Map<string, Collection>();
  const media: Media[] = [];
  const sources: Record<string, Source> = {};
  const files = entries.filter((e) => !e.folder && isMedia(e.name));
  const groups = new Map<string, DriveEntry[]>();
  for (const f of files) {
    const top = f.path[0] ?? "";
    // « THIES » et « Thiès », ou « Unknown_Album », sont regroupés avec leur dossier principal.
    const key = top ? norm(top) : "";
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  for (const [key, list] of groups) {
    const info = key ? folderInfo(list[0].path[0]) : { title: "Enregistrements isolés", category: "archives" as Category };
    const id = slug(info.title);
    const index = collections.size;
    if (!collections.has(id)) collections.set(id, { id, title: info.title, category: info.category, cover: PHOTOS[index % PHOTOS.length], order: index });
    const playable = new Set(list.filter((f) => probes[f.id]?.duration && probes[f.id].codecOk).map((f) => twinKey(f.name)));
    const taken = new Set<string>();
    for (const f of list.sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }))) {
      const p = probes[f.id] ?? {};
      if (!p.bytes || p.error) continue; // fichier vide ou illisible à la source
      const ext = extOf(f.name);
      const ok = Boolean(p.duration && p.codecOk);
      const twin = twinKey(f.name);
      if (!ok && playable.has(twin)) continue; // une version lisible existe déjà
      const k = ok ? `${twin}:${p.bytes}` : twin;
      if (taken.has(k)) continue; // copie identique
      taken.add(k);
      const t = fileInfo(f.name, key ? info.title : null, list.length);
      const same = media.filter((m) => m.collection === id && m.title.replace(/ \(\d+\)$/, "") === t.title).length;
      if (same) t.title += ` (${same + 1})`;
      const mid = mediaId(f.id);
      const kind = p.hasVideo ?? VIDEO.has(ext) ? "video" : "audio";
      media.push({
        id: mid, kind, title: t.title, collection: id, category: info.category, order: t.order, duration: Math.round(p.duration ?? 0),
        bytes: p.bytes, mime: ok && ext === "3gp" ? "video/mp4" : MIME[ext], ext, cover: PHOTOS[(index + media.length) % PHOTOS.length], status: ok ? "ready" : "convert", addedAt: addedAt(f.id),
      });
      sources[mid] = { ref: `drive:${f.id}`, preview: p.preview ?? [], previewMode: p.previewMode ?? "cut" };
    }
  }
  const kept = new Set(Object.values(sources).map((s) => s.ref.slice(6)));
  return { collections: [...collections.values()], media, sources, skipped: files.filter((f) => !kept.has(f.id)).map((f) => f.id) };
}
