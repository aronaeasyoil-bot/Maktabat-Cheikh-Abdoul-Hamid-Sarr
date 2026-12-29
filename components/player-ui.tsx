"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PREVIEW_SECONDS } from "@/lib/preview.ts";
import { clock, useApp } from "./app.tsx";
import { usePlayer, useTime } from "./player.tsx";
import { Bars, Dialog, Fav, Pic, useActions } from "./ui.tsx";
import { Icon } from "./icons.tsx";

function Seek({ thin }: { thin?: boolean }) {
  const { current: m, seek } = usePlayer(), time = useTime(), { t, whole } = useApp();
  const [drag, setDrag] = useState<number | null>(null);
  if (!m) return null;
  const v = Math.min(drag ?? time, m.duration);
  const style = { "--p": `${(v / m.duration) * 100}%`, "--f": whole(m.id) ? "100%" : `${(PREVIEW_SECONDS / m.duration) * 100}%` } as React.CSSProperties;
  return (
    <div className={`seek${thin ? " thin" : ""}`} dir="ltr">
      <span>{clock(v)}</span>
      <input type="range" min={0} max={m.duration} step={1} value={Math.floor(v)} style={style} aria-label={t.progress} aria-valuetext={`${clock(v)} / ${clock(m.duration)}`}
        onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={() => { if (drag !== null) { seek(drag); setDrag(null); } }} onKeyUp={() => { if (drag !== null) { seek(drag); setDrag(null); } }} onBlur={() => setDrag(null)} />
      <span>{clock(m.duration)}</span>
    </div>
  );
}
function Transport({ big }: { big?: boolean }) {
  const p = usePlayer(), { t } = useApp(), s = big ? 32 : 24;
  return (
    <div className={`transport${big ? " big" : ""}`} dir="ltr">
      <button className={`ib${p.shuffled ? " on" : ""}`} aria-pressed={p.shuffled} aria-label={t.shuffle} onClick={p.toggleShuffle}><Icon name="shuffle" size={20} /></button>
      <button className="ib" aria-label={t.prev} onClick={p.prev}><Icon name="prev" size={s - 4} /></button>
      <button className="ib" aria-label={t.back15} onClick={() => p.skip(-15)}><Icon name="back" size={s} /></button>
      <button className="pp" aria-label={p.playing ? t.pause : t.play} onClick={p.toggle}>{p.waiting && p.playing ? <span className="spin" /> : <Icon name={p.playing ? "pause" : "play"} size={big ? 34 : 24} />}</button>
      <button className="ib" aria-label={t.fwd15} onClick={() => p.skip(15)}><Icon name="fwd" size={s} /></button>
      <button className="ib" aria-label={t.next} onClick={p.next}><Icon name="next" size={s - 4} /></button>
      <button className={`ib${p.repeat !== "off" ? " on" : ""}`} aria-pressed={p.repeat !== "off"} aria-label={p.repeat === "one" ? t.repeatOne : t.repeat} onClick={p.cycleRepeat}><Icon name="repeat" size={20} />{p.repeat === "one" && <sup>1</sup>}</button>
    </div>
  );
}
function Volume() {
  const p = usePlayer(), { t } = useApp();
  if (!p.canVolume) return null;
  const v = p.muted ? 0 : p.volume;
  return (
    <div className="vol" dir="ltr">
      <button className="ib" aria-label={t.mute} aria-pressed={p.muted} onClick={() => p.setMuted(!p.muted)}><Icon name={v ? "volume" : "mute"} size={20} /></button>
      <input type="range" min={0} max={1} step={0.05} value={v} aria-label={t.volume} style={{ "--p": `${v * 100}%`, "--f": "100%" } as React.CSSProperties} onChange={(e) => p.setVolume(Number(e.target.value))} />
    </div>
  );
}
const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
function Options({ kind, onClose }: { kind: "sleep" | "speed" | null; onClose: () => void }) {
  const p = usePlayer(), { t } = useApp();
  const row = (label: string, on: boolean, fn: () => void) => <li key={label}><button aria-pressed={on} onClick={() => { fn(); onClose(); }}>{label}{on && <Icon name="check" size={20} />}</button></li>;
  return (
    <Dialog open={Boolean(kind)} onClose={onClose} title={kind === "speed" ? t.speed : t.sleep}>
      <ul className="menu">{kind === "speed" ? RATES.map((r) => row(`${r}×`, p.rate === r, () => p.setRate(r)))
        : [row(t.sleepOff, !p.sleep, () => p.setSleep(null)), ...[5, 15, 30, 45, 60, 90].map((m) => row(`${m} ${t.minutes}`, false, () => p.setSleep({ until: Date.now() + m * 60_000 }))), row(t.sleepEnd, p.sleep === "track", () => p.setSleep("track"))]}</ul>
    </Dialog>
  );
}
function QueueList() {
  const p = usePlayer(), { t, media } = useApp();
  const next = p.queue.ids.slice(p.queue.index + 1, p.queue.index + 101);
  if (!next.length) return <p className="empty">{t.queueEmpty}</p>;
  return <ol className="qlist">{next.map((id, k) => { const m = media.get(id), i = p.queue.index + 1 + k; return m && (
    <li key={`${id}-${i}`}><button className="go" onClick={() => p.jump(i)}><span className="thumb"><Pic src={m.cover} sizes="48px" /></span><span className="txt"><b dir="auto">{m.title}</b><small>{clock(m.duration)}</small></span></button>
      <button className="ib" aria-label={`${t.remove} : ${m.title}`} onClick={() => p.removeAt(i)}><Icon name="x" size={18} /></button></li>); })}</ol>;
}
function SleepLabel() {
  const { sleep } = usePlayer(), { t } = useApp();
  useTime();
  if (!sleep) return null;
  return <small>{sleep === "track" ? "1" : `${Math.max(1, Math.ceil((sleep.until - Date.now()) / 60_000))} ${t.minutes}`}</small>;
}

export function PlayerBar() {
  const p = usePlayer(), app = useApp(), { t } = app, m = p.current, time = useTime();
  const [opt, setOpt] = useState<"sleep" | "speed" | null>(null);
  if (!m) return null;
  return (
    <aside className="bar" aria-label={t.nowPlaying}>
      <i className="hair" style={{ width: `${Math.min(100, (time / m.duration) * 100)}%` }} />
      <button className="what" onClick={() => p.setExpanded(true)} aria-label={`${t.openPlayer} : ${m.title}`}>
        <span className="thumb" data-video-slot={p.isVideo ? "mini" : undefined}><Pic src={m.cover} sizes="56px" /></span>
        <span className="txt"><b dir="auto">{m.title}</b><small>{p.playing && <Bars />}{app.whole(m.id) ? app.collections.get(m.collection)?.title : t.previewBadge}</small></span>
      </button>
      <div className="mid"><Transport /><Seek thin /></div>
      <div className="mini"><Fav id={m.id} /><button className="ib solid" aria-label={p.playing ? t.pause : t.play} onClick={p.toggle}>{p.waiting && p.playing ? <span className="spin" /> : <Icon name={p.playing ? "pause" : "play"} />}</button><button className="ib" aria-label={t.next} onClick={p.next}><Icon name="next" size={20} /></button></div>
      <div className="side"><Fav id={m.id} /><button className="ib txtb" onClick={() => setOpt("speed")} aria-label={`${t.speed} ${p.rate}×`}>{p.rate}×</button><button className={`ib${p.sleep ? " on" : ""}`} onClick={() => setOpt("sleep")} aria-label={t.sleep}><Icon name="moon" size={20} /></button><Volume /><button className="ib" onClick={() => p.setExpanded(true)} aria-label={t.openPlayer}><Icon name="full" size={20} /></button></div>
      <Options kind={opt} onClose={() => setOpt(null)} />
    </aside>
  );
}

export function FullPlayer() {
  const p = usePlayer(), app = useApp(), { t } = app, m = p.current, open = useActions();
  const [tab, setTab] = useState<"now" | "queue">("now");
  const [opt, setOpt] = useState<"sleep" | "speed" | null>(null);
  const close = useRef<HTMLButtonElement>(null);
  const touch = useRef(0);
  useEffect(() => {
    if (!p.expanded) return;
    setTab("now");
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && p.setExpanded(false);
    window.addEventListener("keydown", esc);
    document.documentElement.classList.add("lock");
    return () => { window.removeEventListener("keydown", esc); document.documentElement.classList.remove("lock"); back?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.expanded]);
  if (!m || !p.expanded) return null;
  return (
    <div className="full" role="dialog" aria-modal="true" aria-label={t.nowPlaying} data-playing={p.playing}
      onTouchStart={(e) => { touch.current = (e.target as HTMLElement).closest("input,.qlist") ? 0 : e.touches[0].clientY; }} onTouchEnd={(e) => { if (touch.current && e.changedTouches[0].clientY - touch.current > 110) p.setExpanded(false); }}>
      <div className="aura" aria-hidden="true"><Pic src={m.cover} sizes="200px" /></div>
      <header><button ref={close} className="ib" aria-label={t.closePlayer} onClick={() => p.setExpanded(false)}><Icon name="down" /></button><p><small>{t.nowPlaying}</small><Link href={`/collections/${m.collection}`} onClick={() => p.setExpanded(false)} dir="auto">{app.collections.get(m.collection)?.title}</Link></p><button className="ib" aria-label={t.more} onClick={() => open(m)}><Icon name="more" /></button></header>
      <div className="stagebox">
        {tab === "queue" ? <div className="queue"><h2>{t.upNext}</h2><QueueList /></div>
          : <div className={`art${p.isVideo ? " vid" : ""}`} data-video-slot={p.isVideo ? "full" : undefined}><Pic src={m.cover} alt="" sizes="(max-width:700px) 86vw, 460px" priority /></div>}
      </div>
      <div className="panel">
        <div className="head"><div><h1 dir="auto">{m.title}</h1><p dir="auto">{app.collections.get(m.collection)?.title}</p></div>{!p.isVideo && <Bars on={p.playing} />}<Fav id={m.id} /></div>
        {p.failed && <p className="alert" role="alert">{t.loadError} <button className="link" onClick={p.retry}>{t.retry}</button></p>}
        <Seek /><Transport big />
        <div className="tools">
          <button className="ib txtb" onClick={() => setOpt("speed")} aria-label={`${t.speed} ${p.rate}×`}>{p.rate}×</button>
          <button className={`ib${p.sleep ? " on" : ""}`} onClick={() => setOpt("sleep")} aria-label={t.sleep}><Icon name="moon" size={21} /><SleepLabel /></button>
          {p.isVideo && <button className="ib" onClick={p.fullscreen} aria-label={t.fullscreen}><Icon name="full" size={21} /></button>}
          <Volume />
          <button className={`ib${tab === "queue" ? " on" : ""}`} aria-pressed={tab === "queue"} onClick={() => setTab(tab === "queue" ? "now" : "queue")} aria-label={t.queue}><Icon name="queue" size={22} /></button>
        </div>
      </div>
      <Options kind={opt} onClose={() => setOpt(null)} />
    </div>
  );
}

export function Gate() {
  const p = usePlayer(), { t, logged, config } = useApp(), locked = p.gate === "locked";
  const go = () => { p.setGate(false); p.setExpanded(false); };
  return (
    <Dialog open={Boolean(p.gate)} onClose={() => p.setGate(false)} title={locked ? t.premiumT : t.previewOver}>
      <div className="gate"><p>{locked ? t.lockedText : t.previewText}</p><p className="price"><b>{config.price}</b> {t.perMonth}</p>
        {logged ? <Link className="btn wide" href="/abonnement" onClick={go}>{t.subscribe}</Link> : <><Link className="btn wide" href="/inscription?suite=/abonnement" onClick={go}>{t.signUp}</Link><Link className="btn ghost wide" href="/connexion?suite=/abonnement" onClick={go}>{t.signIn}</Link></>}
        {!locked && <button className="link" onClick={() => { p.setGate(false); p.next(); }}>{t.otherPreview}</button>}</div>
    </Dialog>
  );
}
