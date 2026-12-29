"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Catalog, PublicMedia } from "@/lib/server/catalog.ts";
import type { Collection } from "@/lib/catalog-build.ts";
import type { Me, Playlist } from "@/lib/server/me.ts";
import { buildIndex, searchIndex } from "@/lib/search.ts";
import { DICTS, isLang, type Dict, type Lang } from "@/lib/i18n.ts";

export type Config = { price: number; pay: "wave" | "qr" | null; waveQr: string; wavePhone: string; mail: boolean; supportEmail: string; whatsapp: string; dailyAudio: string; dailyVideo: string; open: boolean; limited: boolean; day: number };
type Local = Pick<Me, "favorites" | "progress" | "playlists">;
const EMPTY: Local = { favorites: [], progress: [], playlists: [] };
const KEY = "mk_library";

export class CallError extends Error { constructor(public code: string) { super(code); } }
export async function call<T = any>(path: string, data: Record<string, unknown> = {}): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) }); } catch { throw new CallError("offline"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new CallError(j.error ?? "default");
  return j;
}

const subscribed = (me: Me) => Boolean(me.premiumUntil && new Date(me.premiumUntil) > new Date());
const useEarly = typeof window === "undefined" ? useEffect : useLayoutEffect;
function useAppValue(p: { catalog: Catalog; accounts: boolean; config: Config }) {
  const { catalog } = p;
  const [me, setMe] = useState<Me>({ accounts: p.accounts, access: true, full: false, user: null, premiumUntil: null, favorites: [], progress: [], playlists: [], payments: [], notices: [] });
  const [config, setConfig] = useState(p.config);
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>("fr");
  const t = DICTS[lang];
  // La page arrive en français, déjà prête ; la langue choisie est appliquée avant de la montrer.
  useEarly(() => {
    const l = document.cookie.match(/mk_lang=(\w+)/)?.[1], d = document.documentElement;
    if (isLang(l)) { setLang(l); d.lang = l; d.dir = l === "ar" ? "rtl" : "ltr"; }
    if (/mk_theme=light/.test(document.cookie)) d.dataset.theme = "light";
  }, []);
  useEarly(() => { if (document.documentElement.lang === lang) delete document.documentElement.dataset.wait; }, [lang]);
  const [local, setLocal] = useState<Local>(EMPTY);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const logged = Boolean(me.user);
  const loggedRef = useRef(logged);
  loggedRef.current = logged;

  const maps = useMemo(() => {
    const media = new Map<string, PublicMedia>(catalog.media.map((m) => [m.id, m]));
    const collections = new Map<string, Collection>(catalog.collections.map((c) => [c.id, c]));
    const byCollection = new Map<string, PublicMedia[]>();
    for (const m of catalog.media) byCollection.set(m.collection, [...(byCollection.get(m.collection) ?? []), m]);
    const index = buildIndex(catalog.media, (m) => `${m.title} ${collections.get(m.collection)?.title ?? ""} ${m.description ?? ""}`);
    const cIndex = buildIndex(catalog.collections, (c) => `${c.title} ${c.description ?? ""}`);
    return { media, collections, byCollection, find: (q: string) => searchIndex(index, q), findCollections: (q: string) => searchIndex(cIndex, q) };
  }, [catalog]);

  const say = useCallback((text: string) => setToast({ text, n: Date.now() }), []);
  useEffect(() => { if (toast) { const h = setTimeout(() => setToast(null), 2800); return () => clearTimeout(h); } }, [toast]);
  const err = useCallback((e: unknown) => {
    const code = e instanceof CallError ? e.code : "default";
    return code === "offline" ? t.offline : ((t as Record<string, string>)[`e_${code}`] ?? t.e_default);
  }, [t]);

  // Sans compte : bibliothèque conservée sur l'appareil.
  useEffect(() => { try { setLocal({ ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }); } catch {} }, []);
  const edit = useCallback((fn: (l: Local) => Local) => {
    if (loggedRef.current) setMe((m) => ({ ...m, ...fn(m) }));
    else setLocal((l) => { const n = fn(l); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} return n; });
  }, []);
  const reload = useCallback(async () => {
    const r = await fetch("/api/me/state", { cache: "no-store" });
    if (!r.ok) return;
    const { config: c, ...m } = await r.json();
    setMe(m);
    setConfig((old) => (Object.keys(c).some((k) => c[k] !== old[k as keyof Config]) ? { ...old, ...c } : old));
  }, []);
  useEffect(() => { reload().catch(() => {}).finally(() => setReady(true)); }, [reload]);
  const push = useCallback((action: string, data: Record<string, unknown>) => {
    if (loggedRef.current) call(`me/${action}`, data).catch((e) => { say(err(e)); reload().catch(() => {}); });
  }, [say, err, reload]);

  const lib: Local = logged ? me : local;
  const favorites = useMemo(() => new Set(lib.favorites), [lib.favorites]);
  const progress = useMemo(() => new Map(lib.progress.map((x) => [x.id, x.position])), [lib.progress]);
  const toggleFavorite = useCallback((id: string) => {
    const on = !favorites.has(id);
    edit((l) => ({ ...l, favorites: on ? [id, ...l.favorites] : l.favorites.filter((x) => x !== id) }));
    push("favorite", { media: id, on });
  }, [favorites, edit, push]);
  const saveProgress = useCallback((id: string, position: number, beacon = false) => {
    position = Math.floor(position);
    edit((l) => ({ ...l, progress: [{ id, position, at: new Date().toISOString() }, ...l.progress.filter((x) => x.id !== id)].slice(0, 200) }));
    if (!loggedRef.current) return;
    if (beacon) navigator.sendBeacon("/api/me/progress", new Blob([JSON.stringify({ media: id, position })], { type: "application/json" }));
    else call("me/progress", { media: id, position }).catch(() => {});
  }, [edit]);
  const clearHistory = useCallback(() => { edit((l) => ({ ...l, progress: [] })); push("history-clear", {}); }, [edit, push]);

  const createPlaylist = useCallback(async (title: string, media?: string) => {
    const id = loggedRef.current ? (await call("me/playlist-create", { title, media })).id : `local-${Date.now().toString(36)}`;
    edit((l) => ({ ...l, playlists: [{ id, title, items: media ? [media] : [] }, ...l.playlists] }));
    return id as string;
  }, [edit]);
  const setPlaylist = useCallback((pl: Playlist) => {
    const old = lib.playlists.find((x) => x.id === pl.id);
    edit((l) => ({ ...l, playlists: l.playlists.map((x) => (x.id === pl.id ? pl : x)) }));
    if (old?.title !== pl.title) push("playlist-rename", { id: pl.id, title: pl.title });
    if (old?.items !== pl.items) push("playlist-items", { id: pl.id, items: pl.items });
  }, [lib.playlists, edit, push]);
  const deletePlaylist = useCallback((id: string) => { edit((l) => ({ ...l, playlists: l.playlists.filter((x) => x.id !== id) })); push("playlist-delete", { id }); }, [edit, push]);

  /** Après connexion : rattache ce qui était sur l'appareil, sans interrompre la lecture. */
  const signedIn = useCallback(async () => {
    if (local.favorites.length || local.progress.length || local.playlists.length) {
      try { await call("me/merge", local); localStorage.removeItem(KEY); setLocal(EMPTY); } catch {}
    }
    await reload();
  }, [local, reload]);
  const signOut = useCallback(async () => { await call("auth/logout"); setMe((m) => ({ ...m, full: false, user: null, premiumUntil: null, favorites: [], progress: [], playlists: [], payments: [], notices: [] })); }, []);

  const premium = config.open || me.full || subscribed(me);
  const reserved = (id: string) => Boolean(maps.collections.get(maps.media.get(id)?.collection ?? "")?.premium);
  return {
    catalog, lang, t, ready, ...maps, me, setMe, logged, premium, reserved, /** S'écoute en entier. */ whole: (id: string) => premium || (!config.limited && !reserved(id)), /** Rien à écouter sans abonnement. */ locked: (id: string) => !premium && reserved(id),
    premiumList: catalog.collections.filter((c) => c.premium), subscribed: subscribed(me), config, favorites, progress, recent: lib.progress, favoriteIds: lib.favorites, playlists: lib.playlists,
    toggleFavorite, saveProgress, clearHistory, createPlaylist, setPlaylist, deletePlaylist, reload, signedIn, signOut, say, err, toast, call,
  };
}
type App = ReturnType<typeof useAppValue>;
const Ctx = createContext<App | null>(null);
export const useApp = () => useContext(Ctx)!;
export function AppProvider({ children, ...p }: Parameters<typeof useAppValue>[0] & { children: React.ReactNode }) {
  return <Ctx.Provider value={useAppValue(p)}>{children}</Ctx.Provider>;
}

export const clock = (s: number) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
export const longTime = (s: number, t: Dict) => {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h} ${t.hours}${m ? ` ${m} ${t.minutes}` : ""}` : `${Math.max(1, m)} ${t.minutes}`;
};
