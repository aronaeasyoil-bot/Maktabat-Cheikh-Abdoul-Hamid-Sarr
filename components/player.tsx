"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PREVIEW_SECONDS } from "@/lib/preview.ts";
import { call, useApp } from "./app.tsx";

const FREE = PREVIEW_SECONDS;
type Repeat = "off" | "all" | "one";
type Queue = { ids: string[]; index: number; plain: string[] | null };
type Sleep = { until: number } | "track" | null;
const NONE: Queue = { ids: [], index: -1, plain: null };
const mix = (a: string[]) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function useEngine() {
  const app = useApp();
  const audio = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [queue, setQueue] = useState<Queue>(NONE);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [rate, setRateState] = useState(1);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [canVolume, setCanVolume] = useState(false);
  const [sleep, setSleep] = useState<Sleep>(null);
  const [gate, setGate] = useState<false | "locked" | "preview">(false);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const current = queue.index >= 0 ? app.media.get(queue.ids[queue.index]) ?? null : null;
  // État lu par les écouteurs du lecteur, toujours à jour sans les réinstaller.
  const live = useRef({ app, queue, repeat, rate, sleep, current, loaded: "", heard: 0, last: 0, counted: false, saved: 0, start: 0, retry: 0, asked: false });
  Object.assign(live.current, { app, queue, repeat, rate, sleep, current });
  const elOf = (kind?: string) => (kind === "video" ? video.current : audio.current);

  const load = useCallback((id: string, go: boolean, at?: number) => {
    const L = live.current, m = L.app.media.get(id);
    const el = elOf(m?.kind);
    if (!m || !el) return;
    if (go) L.asked = true;
    const other = el === audio.current ? video.current : audio.current;
    if (other?.src) { other.pause(); other.removeAttribute("src"); other.load(); }
    const saved = at ?? L.app.progress.get(id) ?? 0;
    const max = L.app.whole(id) ? m.duration - 20 : FREE - 10;
    L.start = saved > 3 && saved < max ? saved : 0;
    Object.assign(L, { loaded: id, heard: 0, last: L.start, counted: false, saved: Date.now() });
    setTime(L.start); setGate(false); setFailed(false);
    el.preload = go ? "auto" : "none";
    el.src = `/api/stream/${id}`;
    el.playbackRate = el.defaultPlaybackRate = L.rate;
    if (go) { setWaiting(true); el.play().catch((e) => { if (e?.name === "NotAllowedError") { setPlaying(false); setWaiting(false); } }); }
  }, []);

  // Compte connu et sans abonnement : on propose l'abonnement, sans rien charger. Le serveur refuse de toute façon.
  const shut = (id: string) => live.current.app.ready && live.current.app.locked(id);
  const start = useCallback((ids: string[], index = 0, shuffled = false) => {
    if (!ids.length) return;
    if (shuffled) { const open = ids.filter((id) => !shut(id)); if (open.length) { ids = open; index = 0; } }
    if (shut(ids[index])) return setGate("locked");
    const from = ids[index];
    ids = ids.filter((id) => !shut(id)); // la lecture automatique passe les contenus réservés
    index = ids.indexOf(from);
    let q: Queue = { ids, index, plain: null };
    if (shuffled) q = { ids: mix(ids), index: 0, plain: ids };
    setQueue(q);
    live.current.queue = q;
    load(q.ids[q.index], true);
  }, [load]);
  const jump = useCallback((index: number) => {
    const q = { ...live.current.queue, index };
    if (!q.ids[index]) return;
    if (shut(q.ids[index])) return setGate("locked");
    setQueue(q); live.current.queue = q;
    load(q.ids[index], true, undefined);
  }, [load]);

  const save = useCallback((beacon = false) => {
    const L = live.current, el = elOf(L.current?.kind);
    if (L.current && el && L.loaded === L.current.id && el.currentTime > 3) { L.saved = Date.now(); L.app.saveProgress(L.current.id, el.currentTime, beacon); }
  }, []);
  const toggle = useCallback(() => {
    const L = live.current, el = elOf(L.current?.kind);
    if (!L.current || !el) return;
    if (!el.paused) return el.pause();
    if (!L.app.whole(L.current.id) && el.currentTime >= FREE - 0.5) return setGate("preview");
    if (!el.src || el.error) return load(L.current.id, true, el.currentTime || undefined);
    setWaiting(el.readyState < 3);
    el.play().catch(() => {});
  }, [load]);
  const seek = useCallback((s: number) => {
    const L = live.current, el = elOf(L.current?.kind);
    if (!L.current || !el) return;
    s = Math.max(0, Math.min(s, L.current.duration - 1));
    if (!L.app.whole(L.current.id) && s >= FREE) { el.pause(); setGate("preview"); return; }
    if (el.readyState) el.currentTime = s; else L.start = s;
    L.last = s; setTime(s);
  }, []);
  const skip = useCallback((d: number) => { const el = elOf(live.current.current?.kind); seek((el?.readyState ? el.currentTime : live.current.start) + d); }, [seek]);
  const next = useCallback((auto = false) => {
    const { queue: q, repeat: r } = live.current;
    if (q.index + 1 < q.ids.length) jump(q.index + 1);
    else if (r === "all" || !auto) jump(0);
    else setPlaying(false);
  }, [jump]);
  const prev = useCallback(() => {
    const { queue: q } = live.current, el = elOf(live.current.current?.kind);
    if (el && el.currentTime > 5) seek(0); else jump(q.index > 0 ? q.index - 1 : q.ids.length - 1);
  }, [jump, seek]);

  // Événements des deux lecteurs (audio et vidéo), présents pendant toute la visite.
  useEffect(() => {
    const L = live.current;
    const els = [audio.current!, video.current!];
    const mine = (e: Event) => e.currentTarget === elOf(L.current?.kind);
    const stop = (el: HTMLMediaElement) => { el.pause(); setGate("preview"); setWaiting(false); if (L.current) L.app.saveProgress(L.current.id, 0); };
    const on: Record<string, (e: Event) => void> = {
      loadedmetadata: (e) => { const el = e.currentTarget as HTMLMediaElement; if (mine(e) && L.start) el.currentTime = L.start; el.playbackRate = L.rate; },
      timeupdate: (e) => {
        const el = e.currentTarget as HTMLMediaElement;
        if (!mine(e) || !el.readyState) return;
        const now = el.currentTime, step = now - L.last;
        setTime(now); L.last = now;
        if (step > 0 && step < 3) L.heard += step;
        if (L.current && !L.app.whole(L.current.id) && now >= FREE) return stop(el);
        if (L.heard >= 20 && !L.counted && L.current) { L.counted = true; call("play", { media: L.current.id }).catch(() => {}); }
        if (Date.now() - L.saved > 12_000 && !el.paused) save();
      },
      playing: (e) => { if (mine(e)) { setPlaying(true); setWaiting(false); setFailed(false); } },
      play: (e) => { if (mine(e)) setPlaying(true); },
      waiting: (e) => { if (mine(e)) setWaiting(true); },
      pause: (e) => { if (mine(e)) { setPlaying(false); setWaiting(false); save(); } },
      ended: (e) => {
        if (!mine(e) || !L.current) return;
        if (!L.app.whole(L.current.id) && L.current.duration > FREE + 2) return stop(e.currentTarget as HTMLMediaElement);
        L.app.saveProgress(L.current.id, 0);
        if (L.sleep === "track") { setSleep(null); setPlaying(false); return; }
        if (L.repeat === "one") load(L.current.id, true, 0); else next(true);
      },
      error: (e) => {
        const el = e.currentTarget as HTMLMediaElement;
        if (!mine(e) || !el.getAttribute("src")) return;
        if (L.current && L.app.locked(L.current.id)) { setPlaying(false); setWaiting(false); return; } // la suite est décidée dès que le compte est connu
        // La fin des octets gratuits peut être signalée comme une erreur réseau.
        if (L.current && !L.app.whole(L.current.id) && L.last > FREE - 12) return stop(el);
        // Lien expiré après une longue pause : on en redemande un et on reprend au même endroit.
        if (L.current && L.last > 0 && Date.now() - L.retry > 60_000) { L.retry = Date.now(); return load(L.current.id, true, L.last); }
        setPlaying(false); setWaiting(false); setFailed(true);
        L.app.reload().catch(() => {}); // l'abonnement a peut-être pris fin
      },
    };
    els.forEach((el) => Object.entries(on).forEach(([k, f]) => el.addEventListener(k, f)));
    const bye = () => save(true);
    window.addEventListener("pagehide", bye);
    const probe = document.createElement("audio");
    probe.volume = 0.5;
    setCanVolume(probe.volume === 0.5); // iOS réserve le volume aux boutons de l'appareil
    return () => { els.forEach((el) => Object.entries(on).forEach(([k, f]) => el.removeEventListener(k, f))); window.removeEventListener("pagehide", bye); };
  }, [load, next, save]);

  // Session précédente : lecteur prêt, sans lancer le son.
  const ready = useRef(false);
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("mk_player") ?? "null");
      if (s) {
        if (typeof s.volume === "number") setVolumeState(s.volume);
        if ([0.75, 1, 1.25, 1.5, 1.75, 2].includes(s.rate)) setRateState(s.rate);
        if (["off", "all", "one"].includes(s.repeat)) setRepeat(s.repeat);
        const ids = (s.ids ?? []).filter((x: string) => app.media.has(x)), index = ids.indexOf(s.ids?.[s.index]);
        if (index >= 0) {
          const q = { ids, index, plain: null };
          let at = 0;
          try { at = (JSON.parse(localStorage.getItem("mk_library") ?? "{}").progress ?? []).find((x: { id: string }) => x.id === ids[index])?.position ?? 0; } catch {}
          live.current.queue = q; setQueue(q); load(ids[index], false, app.progress.get(ids[index]) ?? at);
        }
      }
    } catch {}
    ready.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (ready.current && queue.ids.length) try { localStorage.setItem("mk_player", JSON.stringify({ ids: queue.ids.slice(0, 500), index: queue.index, volume, rate, repeat })); } catch {}
  }, [queue, volume, rate, repeat]);
  useEffect(() => { for (const el of [audio.current, video.current]) if (el) { el.volume = volume; el.muted = muted; el.playbackRate = el.defaultPlaybackRate = rate; } }, [volume, muted, rate]);

  // L'abonnement vient de changer : on recharge la source au même endroit.
  const was = useRef(app.premium);
  useEffect(() => {
    if (was.current === app.premium) return;
    was.current = app.premium;
    const L = live.current, el = elOf(L.current?.kind);
    if (L.current && el) load(L.current.id, app.premium && !el.paused, app.premium ? el.currentTime : 0);
  }, [app.premium, load]);
  // Pas d'abonnement : le lecteur se vide et la proposition s'affiche si la personne avait demandé une écoute.
  useEffect(() => {
    const L = live.current;
    if (!app.ready || !L.current || !app.locked(L.current.id)) return;
    for (const el of [audio.current, video.current]) if (el) { el.pause(); el.removeAttribute("src"); el.load(); }
    setQueue(NONE); L.queue = NONE; L.loaded = "";
    setPlaying(false); setWaiting(false); setFailed(false); setExpanded(false); setGate(L.asked && "locked");
    L.asked = false;
  }, [app.ready, app.premium, app.config.limited, current]);
  // Le compte arrive juste après la page : on rejoint la position enregistrée, même si l'écoute vient de commencer.
  useEffect(() => {
    const L = live.current, el = elOf(L.current?.kind), at = L.current ? L.app.progress.get(L.current.id) ?? 0 : 0;
    if (!app.ready || !app.logged || !L.current || !el || L.start || el.currentTime > 8) return;
    if (at <= 3 || at >= (L.app.whole(L.current.id) ? L.current.duration - 20 : FREE - 10)) return;
    L.start = L.last = at; setTime(at);
    if (el.readyState) el.currentTime = at;
  }, [app.ready, app.logged]);

  useEffect(() => {
    if (!sleep || sleep === "track") return;
    const h = setTimeout(() => { elOf(live.current.current?.kind)?.pause(); setSleep(null); }, Math.max(0, sleep.until - Date.now()));
    return () => clearTimeout(h);
  }, [sleep]);

  // Écran verrouillé, casque, montre.
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: current.title, artist: app.collections.get(current.collection)?.title ?? "Nafahat Hamidiya", album: "Nafahat Hamidiya · Cheikh Abdoul Hamid Sarr",
      artwork: [{ src: new URL(current.cover, location.href).href, sizes: "1254x1254", type: "image/jpeg" }],
    });
    const set = (a: MediaSessionAction, f: MediaSessionActionHandler) => { try { ms.setActionHandler(a, f); } catch {} };
    set("play", toggle); set("pause", () => elOf(live.current.current?.kind)?.pause());
    set("previoustrack", prev); set("nexttrack", () => next());
    set("seekbackward", (d) => skip(-(d.seekOffset ?? 15))); set("seekforward", (d) => skip(d.seekOffset ?? 15));
    set("seekto", (d) => d.seekTime != null && seek(d.seekTime));
  }, [current, app.collections, toggle, prev, next, skip, seek]);
  const second = Math.floor(time);
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    try { navigator.mediaSession.setPositionState({ duration: current.duration, position: Math.min(second, current.duration), playbackRate: rate }); } catch {}
  }, [current, playing, rate, second]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input,textarea,select,button,a,[role=slider],dialog")) return;
      if (e.code === "Space" && live.current.current) { e.preventDefault(); toggle(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [toggle]);

  // La vidéo reste un seul et même élément ; elle est posée sur l'emplacement visible.
  const isVideo = current?.kind === "video";
  useLayoutEffect(() => {
    const box = stage.current;
    if (!box) return;
    let raf = 0, still = 0, before = "";
    const place = () => {
      const slot = isVideo ? [...document.querySelectorAll<HTMLElement>("[data-video-slot]")].filter((x) => x.offsetParent !== null || x.getClientRects().length).at(-1) : null;
      if (!slot) box.style.visibility = "hidden";
      else {
        const r = slot.getBoundingClientRect();
        Object.assign(box.style, { visibility: "visible", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: getComputedStyle(slot).borderRadius, zIndex: slot.dataset.videoSlot === "full" ? "71" : "41" });
        const now = `${r.left},${r.top},${r.width},${r.height}`;
        still = now === before ? still + 1 : 0; before = now;
      }
      if (still < 30 && isVideo) raf = requestAnimationFrame(place);
    };
    const kick = () => { cancelAnimationFrame(raf); still = 0; place(); };
    kick();
    window.addEventListener("resize", kick);
    const mo = new MutationObserver(kick);
    if (isVideo) mo.observe(document.body, { childList: true, subtree: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", kick); mo.disconnect(); };
  }, [isVideo, expanded]);

  const actions = useMemo(() => ({
    start, jump, toggle, seek, skip, next: () => next(), prev, setExpanded, setSleep, setGate,
    retry: () => { const L = live.current; if (L.current) load(L.current.id, true, L.last); },
    setVolume: (v: number) => { setVolumeState(v); setMuted(false); }, setMuted, setRate: setRateState,
    cycleRepeat: () => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off")),
    toggleShuffle: () => setQueue((q) => {
      const id = q.ids[q.index];
      if (q.plain) return { ids: q.plain, index: Math.max(0, q.plain.indexOf(id)), plain: null };
      return { ids: [...q.ids.slice(0, q.index + 1), ...mix(q.ids.slice(q.index + 1))], index: q.index, plain: q.ids };
    }),
    add: (id: string, soon: boolean) => {
      if (shut(id)) return setGate("locked");
      if (live.current.queue.index < 0) return start([id]);
      setQueue((q) => { const ids = [...q.ids]; ids.splice(soon ? q.index + 1 : ids.length, 0, id); return { ...q, ids, plain: q.plain ? [...q.plain, id] : null }; });
    },
    removeAt: (i: number) => setQueue((q) => (i <= q.index ? q : { ...q, ids: q.ids.filter((_, k) => k !== i), plain: q.plain?.filter((x) => x !== q.ids[i]) ?? null })),
    fullscreen: () => { const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null; if (v?.requestFullscreen) v.requestFullscreen().catch(() => {}); else v?.webkitEnterFullscreen?.(); },
  }), [start, jump, toggle, seek, skip, next, prev, load]);

  const state = useMemo(() => ({ current, queue, playing, waiting, repeat, rate, volume, muted, canVolume, sleep, gate, failed, expanded, isVideo, shuffled: Boolean(queue.plain), ...actions }),
    [current, queue, playing, waiting, repeat, rate, volume, muted, canVolume, sleep, gate, failed, expanded, isVideo, actions]);
  return { state, time, audio, video, stage };
}
type State = ReturnType<typeof useEngine>["state"];
const Ctx = createContext<State | null>(null);
const Time = createContext(0);
export const usePlayer = () => useContext(Ctx)!;
export const useTime = () => useContext(Time);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { state, time, audio, video, stage } = useEngine();
  return (
    <Ctx.Provider value={state}>
      <Time.Provider value={time}>{children}</Time.Provider>
      <audio ref={audio} preload="none" />
      <div ref={stage} className="video-stage" style={{ visibility: "hidden" }} onClick={() => (state.expanded ? state.toggle() : state.setExpanded(true))}>
        <video ref={video} playsInline preload="none" controlsList="nodownload noremoteplayback" disablePictureInPicture />
      </div>
    </Ctx.Provider>
  );
}
