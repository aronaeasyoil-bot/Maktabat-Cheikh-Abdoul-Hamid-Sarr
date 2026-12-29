"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Collection } from "@/lib/catalog-build.ts";
import { alternate, HERO_PHOTOS, photo, photoOf } from "@/lib/covers.ts";
import type { PublicMedia } from "@/lib/server/catalog.ts";
import type { Doc } from "@/lib/server/content.ts";
import type { Playlist } from "@/lib/server/me.ts";
import { longTime, useApp } from "./app.tsx";
import { usePlayer } from "./player.tsx";
import { Bars, CollectionCard, Dialog, Empty, Fav, MediaCard, Pic, Rail, Track, useActions } from "./ui.tsx";
import { Icon } from "./icons.tsx";

const byName = (l: Collection[]) => [...l].sort((a, b) => a.title.localeCompare(b.title, "fr"));
const SECTIONS = ["enseignements", "conferences", "gamou", "ziar", "khoutba", "archives", "videos"] as const;

/** Listes calculées à partir du catalogue réel et des écoutes réelles. */
function useLists() {
  const app = useApp();
  return useMemo(() => {
    const { catalog, media, config, recent, favoriteIds } = app;
    const get = (ids: string[]) => ids.map((id) => media.get(id)).filter((m): m is PublicMedia => Boolean(m));
    const teach = catalog.media.filter((m) => m.kind === "audio" && ["enseignements", "khoutba"].includes(m.category) && m.duration > 300);
    const videos = catalog.media.filter((m) => m.kind === "video");
    const daily = media.get(config.dailyAudio) ?? teach[(config.day * 37) % Math.max(1, teach.length)];
    const dailyVideo = media.get(config.dailyVideo) ?? [0, 1, 2, 3].map((d) => videos[(config.day + d) % Math.max(1, videos.length)]).find((v) => v && photoOf(v.cover) !== photoOf(daily?.cover ?? ""));
    const going = get(recent.filter((p) => p.position > 5).map((p) => p.id));
    // Une carte par collection évite d'afficher dix fois la même série.
    const firsts = (list: PublicMedia[]) => { const seen = new Set<string>(); return list.filter((m) => !seen.has(m.collection) && seen.add(m.collection)); };
    const newest = alternate(firsts([...catalog.media].sort((a, b) => b.addedAt.localeCompare(a.addedAt))));
    const heard = new Set(recent.map((p) => p.id));
    const taste = new Map<string, number>();
    for (const m of get([...recent.map((p) => p.id), ...favoriteIds])) { taste.set(m.collection, (taste.get(m.collection) ?? 0) + 3); taste.set(m.category, (taste.get(m.category) ?? 0) + 1); }
    const personal = taste.size > 0;
    const score = (m: PublicMedia) => (taste.get(m.collection) ?? 0) + (taste.get(m.category) ?? 0) + (m.featured ? 2 : 0);
    const forYou = personal ? catalog.media.filter((m) => !heard.has(m.id) && score(m) > 0).sort((a, b) => score(b) - score(a)).slice(0, 60)
      : alternate(firsts([...catalog.media.filter((m) => m.featured), ...catalog.media.slice(config.day % 40), ...catalog.media]));
    return { daily, dailyVideo, going, newest, popular: get(catalog.popular), forYou, personal, get };
  }, [app]);
}

export function SearchBox({ value, onChange, auto }: { value: string; onChange: (v: string) => void; auto?: boolean }) {
  const { t } = useApp();
  return <div className="searchbox"><Icon name="search" size={21} /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={t.searchHint} aria-label={t.search} autoFocus={auto} autoComplete="off" enterKeyHint="search" />{value && <button type="button" className="ib" onClick={() => onChange("")} aria-label={t.close}><Icon name="x" size={18} /></button>}</div>;
}

function Hero() {
  const app = useApp(), pl = usePlayer(), { t } = app;
  const slides = Object.entries(HERO_PHOTOS).map(([id, n]) => ({ c: app.collections.get(id), photo: photo(n) })).filter((s) => s.c);
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hold, setHold] = useState(false);
  const x = useRef(0);
  const [turned, setTurned] = useState(false);
  useEffect(() => { if (i) setTurned(true); }, [i]);
  useEffect(() => { if (matchMedia("(prefers-reduced-motion:reduce)").matches) setAuto(false); }, []);
  useEffect(() => { if (!auto || hold || slides.length < 2) return; const h = setTimeout(() => setI((n) => (n + 1) % slides.length), 7000); return () => clearTimeout(h); }, [i, auto, hold, slides.length]);
  if (!slides.length) return null;
  const s = slides[i % slides.length], c = s.c!, list = app.byCollection.get(c.id)!;
  const go = (d: number) => setI((n) => (n + d + slides.length) % slides.length);
  return (
    <section className="hero" aria-roledescription="carousel" aria-label={t.heroKicker} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
      onTouchStart={(e) => { x.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - x.current; if (Math.abs(d) > 50) go(d < 0 === (app.lang !== "ar") ? 1 : -1); }}>
      {slides.map((sl, n) => (turned ? [0, 1, slides.length - 1] : [0, 1]).includes((n - i + slides.length) % slides.length) && <div key={sl.photo} className={`photo${n === i ? " on" : ""}`}><Pic src={sl.photo} alt={n === i ? "Cheikh Abdoul Hamid Sarr" : ""} sizes="(max-width:900px) 100vw, 760px" priority={n === 0} /></div>)}
      <div className="copy" key={c.id}>
        <p>{t.heroKicker}</p><h1 dir="auto">{c.title}</h1>
        <p className="meta">{list.length} {t.items} · {longTime(list.reduce((a, m) => a + m.duration, 0), t)}</p>
        <div className="cta"><button className="btn" onClick={() => pl.start(list.map((m) => m.id))}><Icon name="play" size={20} />{t.listenNow}</button><Link className="btn ghost" href={`/collections/${c.id}`}>{t.discover}</Link></div>
      </div>
      <div className="dots">{slides.map((_, n) => <button key={n} aria-label={`${t.slide} ${n + 1}`} aria-current={n === i} onClick={() => setI(n)}><i /></button>)}<button className="ib" onClick={() => setAuto(!auto)} aria-label={auto ? t.heroPause : t.heroPlay}><Icon name={auto ? "pause" : "play"} size={16} /></button></div>
    </section>
  );
}

function Daily({ m, label }: { m: PublicMedia; label: string }) {
  const pl = usePlayer(), { t, collections } = useApp(), here = pl.current?.id === m.id && pl.playing;
  return (
    <article className="daily">
      <div className="cover"><Pic src={m.cover} sizes="(max-width:700px) 40vw, 260px" /></div>
      <div><h2>{label}</h2><Link href={`/ecouter/${m.id}`}><h3 dir="auto">{m.title}</h3></Link><p dir="auto">{collections.get(m.collection)?.title} · {longTime(m.duration, t)}</p>
        <button className="btn sm" onClick={() => (pl.current?.id === m.id ? pl.toggle() : pl.start([m.id]))}>{here ? <Bars /> : <Icon name="play" size={18} />}{here ? t.pause : m.kind === "video" ? t.watch : t.listen}</button></div>
    </article>
  );
}

export function Home({ docs }: { docs: Doc[] }) {
  const app = useApp(), { t, catalog } = app, L = useLists(), router = useRouter();
  const [q, setQ] = useState("");
  const bySize = (l: Collection[]) => [...l].sort((a, b) => (app.byCollection.get(b.id)?.length ?? 0) - (app.byCollection.get(a.id)?.length ?? 0));
  const rail = (title: string, key: string, list: PublicMedia[], empty?: string) => (
    <Rail title={title} href={list.length ? `/section/${key}` : undefined} empty={list.length ? undefined : empty}>{list.slice(0, 14).map((m) => <MediaCard key={m.id} m={m} list={list} />)}</Rail>
  );
  const folders = (key: "enseignements" | "conferences" | "gamou" | "archives") => {
    return <Rail title={t[key]} href={`/section/${key}`}>{byName(catalog.collections.filter((c) => c.category === key)).map((c) => <CollectionCard key={c.id} c={c} />)}</Rail>;
  };
  return (
    <>
      <Hero />
      <form className="home-search" role="search" onSubmit={(e) => { e.preventDefault(); router.push(`/recherche?q=${encodeURIComponent(q)}`); }}><SearchBox value={q} onChange={setQ} />
        {q.trim().length > 1 && <Suggest q={q} />}</form>
      {app.ready && !app.premium && app.premiumList.length > 0 && <section className="box between offer-bar"><div><h2>{t.premiumT}</h2><p>{t.subText} <b dir="auto">{app.premiumList.map((c) => c.title).join(", ")}</b> · <b>{app.config.price}</b> {t.perMonth}</p></div><Link className="btn" href="/abonnement">{t.subscribe}</Link></section>}
      <div className="dailies">{L.daily && <Daily m={L.daily} label={t.dailyAudio} />}{L.dailyVideo && <Daily m={L.dailyVideo} label={t.dailyVideo} />}</div>
      {rail(t.continueL, "reprendre", L.going, t.continueEmpty)}
      <Rail title={t.collections} href="/bibliotheque">{alternate(bySize(catalog.collections).slice(0, 14)).map((c) => <CollectionCard key={c.id} c={c} />)}</Rail>
      {rail(t.newest, "nouveautes", L.newest)}
      {rail(t.popular, "plus-ecoutes", L.popular, t.popularEmpty)}
      {rail(L.personal ? t.forYou : t.toDiscover, "pour-vous", L.forYou)}
      {folders("conferences")}{folders("gamou")}{folders("enseignements")}{folders("archives")}
      <Rail title={t.digital} href={docs.length ? "/documents" : undefined} empty={docs.length ? undefined : t.docsEmpty}>{docs.slice(0, 14).map((d) => <DocCard key={d.id} d={d} />)}</Rail>
    </>
  );
}
function Suggest({ q }: { q: string }) {
  const { find, findCollections, t } = useApp(), dq = useDeferredValue(q);
  const cs = useMemo(() => findCollections(dq).slice(0, 3), [findCollections, dq]), ms = useMemo(() => find(dq).slice(0, 5), [find, dq]);
  if (!cs.length && !ms.length) return <p className="suggest empty">{t.noResult} « {q} »</p>;
  return <ul className="suggest">{cs.map((c) => <li key={c.id}><Link href={`/collections/${c.id}`}><Icon name="folder" size={18} /><span dir="auto">{c.title}</span></Link></li>)}{ms.map((m) => <li key={m.id}><Link href={`/ecouter/${m.id}`}><Icon name="play" size={18} /><span dir="auto">{m.title}</span></Link></li>)}</ul>;
}

const DocCard = ({ d }: { d: Doc }) => <Link className="doc" href={`/documents/${d.id}`}>{d.cover ? <span className="cover"><Pic src={d.cover} sizes="180px" /></span> : <span className="cover plain"><Icon name="book" size={34} /></span>}<b dir="auto">{d.title}</b><small>{d.author ?? d.kind}</small></Link>;
export function Documents({ docs }: { docs: Doc[] }) {
  const { t } = useApp();
  return <div className="page"><h1>{t.digital}</h1>{docs.length ? <div className="grid">{docs.map((d) => <DocCard key={d.id} d={d} />)}</div> : <Empty icon="book" text={t.docsEmpty} />}</div>;
}
export function DocView({ d }: { d: Doc & { body: string | null } }) {
  const { t } = useApp();
  return <article className="page prose"><h1 dir="auto">{d.title}</h1>{d.author && <p className="muted">{d.author}</p>}{d.summary && <p dir="auto" className="lead">{d.summary}</p>}
    {d.file_url && <p><a className="btn" href={d.file_url} target="_blank" rel="noreferrer"><Icon name="book" size={20} />{t.read} (PDF)</a></p>}
    {d.body?.split(/\n{2,}/).map((p, i) => <p key={i} dir="auto">{p}</p>)}</article>;
}

export function SearchView() {
  const app = useApp(), { t } = app, sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? ""), [kind, setKind] = useState("");
  const dq = useDeferredValue(q.trim());
  useEffect(() => { const h = setTimeout(() => window.history.replaceState(null, "", q ? `/recherche?q=${encodeURIComponent(q)}` : "/recherche"), 300); return () => clearTimeout(h); }, [q]);
  const all = useMemo(() => (dq ? app.find(dq) : []), [app.find, dq]);
  const cs = useMemo(() => (dq ? app.findCollections(dq) : []), [app.findCollections, dq]);
  const kinds = SECTIONS.filter((k) => all.some((m) => m.category === k));
  const ms = kind && kinds.includes(kind as never) ? all.filter((m) => m.category === kind) : all;
  return (
    <div className="page"><h1>{t.search}</h1><SearchBox value={q} onChange={setQ} auto />
      {!dq ? <><h2>{t.browse}</h2><div className="tiles">{SECTIONS.map((k, i) => <Link key={k} href={`/section/${k}`}><Pic src={photo([4, 11, 2, 9, 8, 7, 6][i])} sizes="260px" /><b>{t[k]}</b></Link>)}</div></>
        : !all.length && !cs.length ? <Empty icon="search" text={`${t.noResult} « ${dq} »`}><p className="muted">{t.tryOther}</p><Link className="btn ghost" href="/bibliotheque">{t.collections}</Link></Empty>
        : <>
          <p className="muted" role="status">{all.length + cs.length} {t.results}</p>
          {cs.length > 0 && <><h2>{t.collections}</h2><div className="grid cc">{cs.slice(0, 8).map((c) => <CollectionCard key={c.id} c={c} />)}</div></>}
          {kinds.length > 1 && <div className="chips"><button aria-pressed={!kind} onClick={() => setKind("")}>{t.all}</button>{kinds.map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{t[k]}</button>)}</div>}
          <ul className="tracks">{ms.slice(0, 80).map((m) => <Track key={m.id} m={m} list={ms} />)}</ul>
        </>}
    </div>
  );
}

function NewPlaylist() {
  const app = useApp(), { t } = app, [open, setOpen] = useState(false), [name, setName] = useState(""), router = useRouter();
  return <><button className="btn sm ghost" onClick={() => setOpen(true)}><Icon name="plus" size={18} />{t.newPlaylist}</button>
    <Dialog open={open} onClose={() => setOpen(false)} title={t.newPlaylist}><form className="inline" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; try { const id = await app.createPlaylist(name.trim()); setOpen(false); setName(""); router.push(`/playlists/${id}`); } catch (x) { app.say(app.err(x)); } }}><input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t.playlistName} aria-label={t.playlistName} /><button className="btn">{t.create}</button></form></Dialog></>;
}
const Lists = ({ list, base = "/playlists/" }: { list: Playlist[]; base?: string }) => {
  const { t, media } = useApp();
  return <ul className="lists">{list.map((p) => <li key={p.id}><Link href={base + p.id}><span className="thumb"><Pic src={media.get(p.items[0])?.cover ?? "/assets/images/photo-1.jpg"} sizes="56px" /></span><span className="txt"><b dir="auto">{p.title}</b><small>{p.items.length} {p.items.length > 1 ? t.items : t.item}</small></span><Icon name="right" size={20} /></Link></li>)}</ul>;
};
export function Library({ official }: { official: Playlist[] }) {
  const app = useApp(), { t, catalog } = app, [k, setK] = useState<string>("");
  const cs = byName(k ? catalog.collections.filter((c) => c.category === k) : catalog.collections);
  return (
    <div className="page"><h1>{t.library}</h1>
      <div className="chips"><button aria-pressed={!k} onClick={() => setK("")}>{t.all}</button>{SECTIONS.map((s) => <button key={s} aria-pressed={k === s} onClick={() => setK(s)}>{t[s]}</button>)}</div>
      <div className="grid cc">{cs.map((c) => <CollectionCard key={c.id} c={c} />)}</div>
      <div className="between"><h2>{t.myPlaylists}</h2><NewPlaylist /></div>
      {app.playlists.length ? <Lists list={app.playlists} /> : <p className="empty">{t.playlistsEmpty}</p>}
      {official.length > 0 && <><h2>{t.official}</h2><Lists list={official} /></>}
    </div>
  );
}

function ListHead({ title, sub, cover, list, children, extra }: { title: string; sub?: string; cover?: string; list: PublicMedia[]; children?: React.ReactNode; extra?: React.ReactNode }) {
  const pl = usePlayer(), { t } = useApp(), ids = list.map((m) => m.id);
  return (
    <header className="lhead">{cover && <div className="cover"><Pic src={cover} sizes="(max-width:700px) 46vw, 230px" priority /></div>}
      <div>{sub && <p className="muted">{sub}</p>}<h1 dir="auto">{title}</h1><p className="muted">{list.length} {list.length > 1 ? t.items : t.item}{list.length > 0 && ` · ${longTime(list.reduce((a, m) => a + m.duration, 0), t)}`}</p>{children}
        <div className="cta">{list.length > 0 && <><button className="btn" onClick={() => pl.start(ids)}><Icon name="play" size={20} />{t.play}</button><button className="btn ghost" onClick={() => pl.start(ids, 0, true)}><Icon name="shuffle" size={20} />{t.shuffle}</button></>}{extra}</div></div>
    </header>
  );
}
/** Contenu d'un grand dossier : un sous-dossier par année ou par lieu, à ouvrir d'un geste. */
function Parts({ list }: { list: PublicMedia[] }) {
  const pl = usePlayer(), { t } = useApp(), [open, setOpen] = useState<string | null>(null);
  const parts = useMemo(() => { const g = new Map<string, PublicMedia[]>(); for (const m of list) g.set(m.part ?? "", [...(g.get(m.part ?? "") ?? []), m]); return [...g]; }, [list]);
  const tracks = (l: PublicMedia[]) => <ol className="tracks">{l.map((m, i) => <Track key={m.id} m={m} list={l} n={i + 1} />)}</ol>;
  if (parts.length < 2) return tracks(list);
  const here = pl.current && list.includes(pl.current) ? pl.current.part ?? "" : null;
  return (
    <ul className="parts">{parts.map(([name, l]) => {
      const on = (open ?? here) === name;
      return (
        <li key={name} className={on ? "on" : ""}>
          <div className="part-head"><h2><button aria-expanded={on} onClick={() => setOpen(on ? "\0" : name)}><Icon name="folder" size={24} /><span><b dir="auto">{name || t.other}</b><small>{l.length} {l.length > 1 ? t.items : t.item} · {longTime(l.reduce((a, m) => a + m.duration, 0), t)}</small></span><Icon name="down" size={20} /></button></h2>
            <button className="ib solid" aria-label={`${t.play} : ${name || t.other}`} onClick={() => pl.start(l.map((m) => m.id))}><Icon name="play" size={19} /></button></div>
          {on && tracks(l)}
        </li>
      );
    })}</ul>
  );
}
export function CollectionView({ id }: { id: string }) {
  const { collections, byCollection, t } = useApp(), c = collections.get(id);
  if (!c) return null;
  const list = byCollection.get(id) ?? [];
  return <div className="page"><ListHead title={c.title} sub={t[c.category as "gamou"]} cover={c.cover} list={list}>{c.description && <p dir="auto">{c.description}</p>}</ListHead><Parts key={id} list={list} /></div>;
}
export function SectionView({ k }: { k: string }) {
  const { t, catalog } = useApp(), L = useLists();
  const special: Record<string, [string, PublicMedia[], string?]> = { reprendre: [t.continueL, L.going, t.continueEmpty], nouveautes: [t.newest, L.newest], "plus-ecoutes": [t.popular, L.popular, t.popularEmpty], "pour-vous": [L.personal ? t.forYou : t.toDiscover, L.forYou] };
  const s = special[k], list = s?.[1] ?? catalog.media.filter((m) => m.category === k), cs = s ? [] : byName(catalog.collections.filter((c) => c.category === k));
  const [n, setN] = useState(60);
  return (
    <div className="page"><ListHead title={s?.[0] ?? t[k as "gamou"]} list={list} />
      {cs.length > 1 && <div className="grid cc">{cs.map((c) => <CollectionCard key={c.id} c={c} />)}</div>}
      {cs.length > 1 ? null : cs.length === 1 && k !== "videos" ? <Parts list={list} /> : list.length ? k === "videos" ? <div className="grid v">{list.map((m) => <MediaCard key={m.id} m={m} list={list} wide />)}</div> : <ul className="tracks">{list.slice(0, n).map((m) => <Track key={m.id} m={m} list={list} />)}</ul> : <Empty icon="clock" text={s?.[2] ?? ""} />}
      {list.length > n && cs.length === 0 && <button className="btn ghost center" onClick={() => setN(n + 100)}>{t.more}</button>}
    </div>
  );
}
export function MediaView({ id }: { id: string }) {
  const app = useApp(), { t } = app, pl = usePlayer(), open = useActions(), m = app.media.get(id);
  if (!m) return null;
  const list = app.byCollection.get(m.collection) ?? [], here = pl.current?.id === id, c = app.collections.get(m.collection)!;
  const near = list.filter((x) => x.id !== id).slice(0, 14);
  return (
    <div className="page">
      <header className="lhead"><div className="cover" data-video-slot={here && m.kind === "video" ? "page" : undefined}><Pic src={m.cover} sizes="(max-width:700px) 60vw, 300px" priority /></div>
        <div><Link className="muted" href={`/collections/${c.id}`} dir="auto">{c.title}</Link><h1 dir="auto">{m.title}</h1><p className="muted">{longTime(m.duration, t)}{!app.whole(id) && ` · ${app.locked(id) ? t.premium : t.previewBadge}`}</p>{m.description && <p dir="auto">{m.description}</p>}
          <div className="cta"><button className="btn" onClick={() => (here ? pl.toggle() : pl.start(list.map((x) => x.id), list.indexOf(m)))}>{here && pl.playing ? <Bars /> : <Icon name="play" size={20} />}{here && pl.playing ? t.pause : m.kind === "video" ? t.watch : t.listen}</button><Fav id={id} /><button className="ib" onClick={() => open(m)} aria-label={t.more}><Icon name="more" /></button></div></div>
      </header>
      {near.length > 0 && <Rail title={t.relatedT} href={`/collections/${c.id}`}>{near.map((x) => <MediaCard key={x.id} m={x} list={list} />)}</Rail>}
    </div>
  );
}
export function Favorites() {
  const app = useApp(), { t } = app, list = app.favoriteIds.map((id) => app.media.get(id)).filter((m): m is PublicMedia => Boolean(m));
  return <div className="page"><ListHead title={t.favorites} list={list} />{!app.logged && list.length > 0 && <p className="muted">{t.onDevice}</p>}{list.length ? <ul className="tracks">{list.map((m) => <Track key={m.id} m={m} list={list} />)}</ul> : <Empty icon="heart" text={t.favEmpty}><Link className="btn ghost" href="/bibliotheque">{t.browse}</Link></Empty>}</div>;
}
export function PlaylistView({ id, official }: { id: string; official: Playlist | null }) {
  const app = useApp(), { t } = app, router = useRouter(), mine = app.playlists.find((p) => p.id === id), p = mine ?? official;
  const [mode, setMode] = useState<"" | "rename" | "delete">(""), [name, setName] = useState("");
  if (!p) return <Missing />;
  const list = p.items.map((x) => app.media.get(x)).filter((m): m is PublicMedia => Boolean(m));
  const move = (i: number, d: number) => { const ids = list.map((m) => m.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; app.setPlaylist({ ...p, items: ids }); };
  return (
    <div className="page"><ListHead title={p.title} sub={mine ? t.playlists : t.official} cover={list[0]?.cover} list={list} extra={mine && <><button className="btn ghost" onClick={() => { setName(p.title); setMode("rename"); }}>{t.rename}</button><button className="ib" aria-label={t.delete} onClick={() => setMode("delete")}><Icon name="trash" /></button></>} />
      {list.length ? <ol className="tracks">{list.map((m, i) => <Track key={m.id} m={m} list={list} n={i + 1} end={mine && <><button className="ib" disabled={!i} aria-label={`↑ ${m.title}`} onClick={() => move(i, -1)}><span className="up"><Icon name="down" size={18} /></span></button><button className="ib" aria-label={`${t.remove} : ${m.title}`} onClick={() => app.setPlaylist({ ...p, items: p.items.filter((x) => x !== m.id) })}><Icon name="x" size={18} /></button></>} />)}</ol> : <Empty icon="queue" text={t.playlistEmpty}><Link className="btn ghost" href="/recherche">{t.browse}</Link></Empty>}
      <Dialog open={mode === "rename"} onClose={() => setMode("")} title={t.rename}><form className="inline" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { app.setPlaylist({ ...p, title: name.trim() }); setMode(""); } }}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label={t.playlistName} /><button className="btn">{t.save}</button></form></Dialog>
      <Dialog open={mode === "delete"} onClose={() => setMode("")} title={t.confirmDelete}><div className="cta"><button className="btn" onClick={() => { app.deletePlaylist(id); router.replace("/bibliotheque"); }}>{t.delete}</button><button className="btn ghost" onClick={() => setMode("")}>{t.close}</button></div></Dialog>
    </div>
  );
}
export function Missing() {
  const { t } = useApp();
  return <div className="page"><Empty icon="search" text={t.notFoundText}><h1>{t.notFound}</h1><Link className="btn" href="/">{t.home}</Link></Empty></div>;
}
