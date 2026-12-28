"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Catalog } from "@/lib/server/catalog.ts";
import { LANGS } from "@/lib/i18n.ts";
import { AppProvider, useApp, type Config } from "./app.tsx";
import { PlayerProvider, usePlayer } from "./player.tsx";
import { FullPlayer, Gate, PlayerBar } from "./player-ui.tsx";
import { ActionsProvider } from "./ui.tsx";
import { Icon } from "./icons.tsx";
import { useContact, WaIcon, WhatsAppButton } from "./whatsapp.tsx";

export const setPref = (k: string, v: string) => { document.cookie = `${k}=${v};path=/;max-age=31536000;samesite=lax`; };
export function setTheme(v: "dark" | "light") {
  setPref("mk_theme", v);
  document.documentElement.dataset.theme = v;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", v === "dark" ? "#090909" : "#ffffff");
}
/** Photos et lecteurs : pas de menu « Enregistrer » ni de glisser-déposer. */
function useGuard() {
  useEffect(() => {
    const no = (e: Event) => { const x = e.target instanceof Element ? e.target : null; if (x?.closest("img,video,audio,.video-stage,.full") || x?.closest("a,button")?.querySelector("img")) e.preventDefault(); };
    document.addEventListener("contextmenu", no); document.addEventListener("dragstart", no);
    return () => { document.removeEventListener("contextmenu", no); document.removeEventListener("dragstart", no); };
  }, []);
}
/** Nom du site, dans le style du logo officiel (conservé dans assets/images). */
const Brand = () => <span className="brand" dir="ltr"><b>Nafahat Hamidiya</b><small>Cheikh Abdoul Hamid Sarr</small></span>;
export function ThemeToggle() {
  const { t } = useApp();
  return <div className="seg" role="group" aria-label={t.theme}><button className="only-light" onClick={() => setTheme("dark")}><Icon name="moon" size={18} />{t.dark}</button><button className="only-dark" onClick={() => setTheme("light")}><Icon name="sun" size={18} />{t.light}</button></div>;
}
export function LangSelect() {
  const { lang, t } = useApp();
  return <select value={lang} aria-label={t.language} onChange={(e) => { setPref("mk_lang", e.target.value); location.reload(); }}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;
}

const TABS = [["/", "home", "home"], ["/recherche", "search", "search"], ["/bibliotheque", "library", "library"], ["/favoris", "heart", "favorites"], ["/profil", "user", "profile"]] as const;
const MORE = [["conferences", "conferences"], ["enseignements", "enseignements"], ["gamou", "gamou"], ["ziar", "ziar"], ["khoutba", "khoutba"], ["archives", "archives"], ["videos", "videos"]] as const;

function Nav({ onGo }: { onGo?: () => void }) {
  const { t } = useApp(), path = usePathname(), contact = useContact();
  const item = (href: string, icon: string, label: string) => <Link key={href} href={href} onClick={onGo} title={label} aria-current={path === href ? "page" : undefined}><Icon name={icon} /><span>{label}</span></Link>;
  return (
    <>
      {TABS.map(([h, i, k]) => item(h, i, t[k]))}
      <hr />
      {MORE.map(([k, d]) => item(`/section/${k}`, k === "videos" ? "full" : "folder", t[d]))}
      {item("/documents", "book", t.digital)}
      <hr />
      {item("/abonnement", "check", t.subscription)}
      <a href={contact.href} title={t.contact} {...(contact.wa ? { target: "_blank", rel: "noreferrer" } : {})}>{contact.wa ? <WaIcon /> : <Icon name="mail" />}<span>{t.contact}</span></a>
    </>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { t, me, logged, ready, toast } = useApp(), { current, expanded } = usePlayer(), path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [thin, setThin] = useState(false);
  useGuard();
  useEffect(() => { setThin(localStorage.getItem("mk_side") === "thin"); if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  useEffect(() => {
    if (!drawer) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [drawer]);
  const menu = () => { if (matchMedia("(min-width:1024px)").matches) setThin((x) => { localStorage.setItem("mk_side", x ? "wide" : "thin"); return !x; }); else setDrawer(true); };
  // Session expirée ou compte désactivé : retour à la connexion.
  useEffect(() => { if (me.accounts && !me.access) location.replace(`/connexion?suite=${encodeURIComponent(location.pathname)}`); }, [me.accounts, me.access]);
  const unread = me.notices.filter((n) => !n.read).length;
  return (
    <>
      <div className={`app${thin ? " thin" : ""}${current ? " has-bar" : ""}`} inert={expanded || undefined}>
        <a className="skip" href="#contenu">{t.skip}</a>
        <header className="top">
          <button className="ib" onClick={menu} aria-label={t.menu} aria-expanded={drawer}><Icon name="menu" /></button>
          <Link className="logo" href="/" aria-label={`Nafahat Hamidiya · Cheikh Abdoul Hamid Sarr, ${t.home}`}><Brand /></Link>
          <Link className="login" href={logged ? "/profil" : "/connexion"}><Icon name="user" size={20} /><span>{logged ? me.user!.name.split(" ")[0] : ready ? t.login : ""}</span>{unread > 0 && <i aria-label={`${unread} ${t.notifications}`}>{unread}</i>}</Link>
        </header>
        <nav className="side-nav" aria-label={t.menu}><Nav /></nav>
        <div className={`drawer${drawer ? " open" : ""}`} inert={!drawer || undefined}>
          <button className="veil" onClick={() => setDrawer(false)} aria-label={t.close} tabIndex={-1} />
          <nav aria-label={t.menu}><button className="ib" onClick={() => setDrawer(false)} aria-label={t.close}><Icon name="x" /></button><Nav onGo={() => setDrawer(false)} /><div className="prefs"><ThemeToggle /><LangSelect /></div></nav>
        </div>
        <main id="contenu" tabIndex={-1}>{children}<footer className="foot"><WhatsAppButton /><p>{t.tagline}</p></footer></main>
        <PlayerBar />
        <nav className="tabs" aria-label="Navigation">{TABS.map(([h, i, k]) => { const on = h === "/" ? path === "/" : path.startsWith(h); return <Link key={h} href={h} aria-current={on ? "page" : undefined}><Icon name={i} size={23} fill={on && (i === "heart")} /><span>{t[k]}</span></Link>; })}</nav>
      </div>
      <FullPlayer />
      <Gate />
      <div className="toast" role="status">{toast && <span key={toast.n}>{toast.text}</span>}</div>
    </>
  );
}

const EMPTY = { media: [], collections: [] } as unknown as Catalog;
/** Cadre des pages d'inscription et de connexion : logo, langue, photo, formulaire. */
export function Entry({ children, ...p }: { accounts: boolean; config: Config; children: React.ReactNode }) {
  useGuard();
  const path = usePathname();
  return (
    <AppProvider {...p} catalog={EMPTY}>
      <div className="entry"><header><span className="logo"><Brand /></span><LangSelect /></header>
        <main id="contenu"><Image className="portrait" src="/assets/images/partage.jpg" alt="Cheikh Abdoul Hamid Sarr" width={1200} height={630} priority sizes="(max-width:480px) 100vw, 440px" />{children}{path !== "/mot-de-passe-oublie" && <footer className="foot"><WhatsAppButton /></footer>}</main></div>
    </AppProvider>
  );
}

export function Shell({ children, ...p }: { catalog: Catalog; accounts: boolean; config: Config; children: React.ReactNode }) {
  return <AppProvider {...p}><PlayerProvider><ActionsProvider><Frame>{children}</Frame></ActionsProvider></PlayerProvider></AppProvider>;
}
