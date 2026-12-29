"use client";
import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { PublicMedia } from "@/lib/server/catalog.ts";
import type { Collection } from "@/lib/catalog-build.ts";
import { clock, useApp } from "./app.tsx";
import { usePlayer } from "./player.tsx";
import { Icon } from "./icons.tsx";

export const Pic = ({ src, alt = "", sizes, priority }: { src: string; alt?: string; sizes: string; priority?: boolean }) =>
  <Image src={src} alt={alt} fill sizes={sizes} priority={priority} unoptimized={!src.startsWith("/assets/")} />;
export const Bars = ({ on = true }: { on?: boolean }) => <span className={`bars${on ? " on" : ""}`} aria-hidden="true"><i /><i /><i /><i /></span>;

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useApp();
  useEffect(() => { const d = ref.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      {open && <div className="sheet-in"><header><h2>{title}</h2><button className="ib" onClick={() => ref.current?.close()} aria-label={t.close}><Icon name="x" /></button></header>{children}</div>}
    </dialog>
  );
}

const Actions = createContext<(m: PublicMedia) => void>(() => {});
export const useActions = () => useContext(Actions);
export function ActionsProvider({ children }: { children: React.ReactNode }) {
  const app = useApp(), pl = usePlayer(), { t } = app;
  const [m, setM] = useState<PublicMedia | null>(null);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState("");
  const close = () => { setM(null); setPicking(false); setName(""); };
  const share = async () => {
    const url = `${location.origin}/ecouter/${m!.id}`;
    try { if (navigator.share) await navigator.share({ title: m!.title, url }); else { await navigator.clipboard.writeText(url); app.say(t.copied); } } catch {}
    close();
  };
  return (
    <Actions.Provider value={setM}>
      {children}
      <Dialog open={Boolean(m)} onClose={close} title={picking ? t.addPlaylist : m?.title ?? ""}>
        {m && (picking ? (
          <>
            <form className="inline" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; try { await app.createPlaylist(name.trim(), m.id); app.say(t.addedTo); close(); } catch (x) { app.say(app.err(x)); } }}>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t.playlistName} aria-label={t.playlistName} /><button className="btn">{t.create}</button>
            </form>
            <ul className="menu">{app.playlists.map((p) => <li key={p.id}><button onClick={() => { if (!p.items.includes(m.id)) app.setPlaylist({ ...p, items: [...p.items, m.id] }); app.say(t.addedTo); close(); }}><Icon name="queue" /><span dir="auto">{p.title}</span><small>{p.items.length}</small></button></li>)}</ul>
          </>
        ) : (
          <ul className="menu">
            <li><button onClick={() => { app.toggleFavorite(m.id); close(); }}><Icon name="heart" fill={app.favorites.has(m.id)} />{app.favorites.has(m.id) ? t.delFav : t.addFav}</button></li>
            <li><button onClick={() => { pl.add(m.id, true); app.say(t.addedQueue); close(); }}><Icon name="next" />{t.playNext}</button></li>
            <li><button onClick={() => { pl.add(m.id, false); app.say(t.addedQueue); close(); }}><Icon name="queue" />{t.addQueue}</button></li>
            <li><button onClick={() => setPicking(true)}><Icon name="plus" />{t.addPlaylist}</button></li>
            <li><Link href={`/collections/${m.collection}`} onClick={() => { close(); pl.setExpanded(false); }}><Icon name="folder" />{t.goCollection}</Link></li>
            <li><button onClick={share}><Icon name="share" />{t.share}</button></li>
          </ul>
        ))}
      </Dialog>
    </Actions.Provider>
  );
}

export function Fav({ id }: { id: string }) {
  const { favorites, toggleFavorite, t } = useApp(), on = favorites.has(id);
  return <button className={`ib fav${on ? " on" : ""}`} aria-pressed={on} aria-label={on ? t.delFav : t.addFav} onClick={() => toggleFavorite(id)}><Icon name="heart" size={21} fill={on} /></button>;
}

/** Numéro de partie lisible sur la pochette. */
const partOf = (title: string) => title.match(/(?:partie|volume) (\d+)/)?.[1];

export function MediaCard({ m, list, wide }: { m: PublicMedia; list: PublicMedia[]; wide?: boolean }) {
  const app = useApp(), pl = usePlayer(), { t } = app;
  const here = pl.current?.id === m.id, part = partOf(m.title), pos = app.progress.get(m.id) ?? 0;
  const go = () => (here ? pl.toggle() : pl.start(list.map((x) => x.id), list.indexOf(m)));
  return (
    <article className={`card${wide ? " wide" : ""}${here ? " here" : ""}`}>
      <div className="cover">
        <Pic src={m.cover} sizes={wide ? "(max-width:700px) 74vw, 330px" : "(max-width:700px) 42vw, 200px"} />
        {part && <span className="part">{part}</span>}
        {here && pl.playing && <Bars />}
        <button className="play" onClick={go} aria-label={`${here && pl.playing ? t.pause : t.play} : ${m.title}`}><Icon name={here && pl.playing ? "pause" : "play"} /></button>
        {pos > 5 && <span className="done"><i style={{ width: `${Math.min(100, (pos / m.duration) * 100)}%` }} /></span>}
      </div>
      <Link href={`/ecouter/${m.id}`}><h3 dir="auto">{m.title}</h3></Link>
      <p><Icon name={m.kind === "video" ? "full" : "volume"} size={14} /> {clock(m.duration)}{app.reserved(m.id) && <span className="prem">{t.premium}</span>}</p>
    </article>
  );
}
export function CollectionCard({ c }: { c: Collection }) {
  const { byCollection, t } = useApp(), list = byCollection.get(c.id) ?? [], n = list.length, parts = new Set(list.map((m) => m.part)).size;
  return (
    <Link className="ccard" href={`/collections/${c.id}`}>
      <Pic src={c.cover} sizes="(max-width:700px) 44vw, 220px" />
      <span><b dir="auto">{c.title}</b><small>{parts > 1 && `${parts} ${t.folders} · `}{n} {n > 1 ? t.items : t.item}{c.premium && <i className="prem">{t.premium}</i>}</small></span>
    </Link>
  );
}
export function Track({ m, list, n, end }: { m: PublicMedia; list: PublicMedia[]; n?: number; end?: React.ReactNode }) {
  const app = useApp(), pl = usePlayer(), open = useActions(), { t } = app;
  const here = pl.current?.id === m.id, pos = app.progress.get(m.id) ?? 0;
  return (
    <li className={`track${here ? " here" : ""}`}>
      <button className="go" onClick={() => (here ? pl.toggle() : pl.start(list.map((x) => x.id), list.indexOf(m)))} aria-label={`${here && pl.playing ? t.pause : t.play} : ${m.title}`}>
        <span className="num">{here && pl.playing ? <Bars /> : n ?? <Icon name="play" size={18} />}</span>
        <span className="thumb"><Pic src={m.cover} sizes="48px" /></span>
        <span className="txt"><b dir="auto">{m.title}</b><small dir="auto">{app.collections.get(m.collection)?.title}{pos > 5 && ` · ${clock(pos)}`}{app.reserved(m.id) && <i className="prem">{t.premium}</i>}</small></span>
      </button>
      <span className="dur">{clock(m.duration)}</span>
      <Fav id={m.id} />
      {end ?? <button className="ib" aria-label={`${t.more} : ${m.title}`} onClick={() => open(m)}><Icon name="more" size={21} /></button>}
    </li>
  );
}
export function Rail({ title, href, children, empty }: { title: string; href?: string; children?: React.ReactNode; empty?: string }) {
  const { t, lang } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const move = (d: number) => ref.current?.scrollBy({ left: d * (lang === "ar" ? -1 : 1) * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="rail" aria-label={title}>
      <header><h2>{title}</h2>
        {!empty && <span className="arrows"><button className="ib" onClick={() => move(-1)} aria-label={`${t.prev} : ${title}`}><Icon name="left" size={20} /></button><button className="ib" onClick={() => move(1)} aria-label={`${t.next} : ${title}`}><Icon name="right" size={20} /></button></span>}
        {href && <Link className="all" href={href} aria-label={`${t.seeAll} : ${title}`}>{t.seeAll}</Link>}</header>
      {empty ? <p className="empty">{empty}</p> : <div className="row" ref={ref}>{children}</div>}
    </section>
  );
}
export const Empty = ({ icon, text, children }: { icon: string; text: string; children?: React.ReactNode }) => <div className="blank"><Icon name={icon} size={40} /><p>{text}</p>{children}</div>;
