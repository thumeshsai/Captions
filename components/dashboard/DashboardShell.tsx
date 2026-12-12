"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Clock, Film, FolderOpen, LayoutDashboard, LogIn, Moon, Settings, Sun, User } from "lucide-react";
import styles from "./Dashboard.module.css";

const navItems = [
  { id: "dashboard-home", href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "my-projects", href: "/dashboard/projects", label: "My Projects", icon: FolderOpen },
  { id: "sample-videos", href: "/dashboard/samples", label: "Sample Videos", icon: Film },
] as const;

type SectionId = (typeof navItems)[number]["id"];

function getSectionIdFromPath(pathname: string): SectionId {
  if (pathname.startsWith("/dashboard/projects")) return "my-projects";
  if (pathname.startsWith("/dashboard/samples")) return "sample-videos";
  return "dashboard-home";
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [activeId, setActiveId] = useState<SectionId>(getSectionIdFromPath(pathname));
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const isClickScrollingRef = useRef(false);
  const clickScrollTimeoutRef = useRef<number | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    const saved = window.localStorage.getItem("captionstudio-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);

  const isDashboardPage = pathname === "/dashboard";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("captionstudio-theme", theme);
  }, [theme]);

  useEffect(() => {
    setActiveId(getSectionIdFromPath(pathname));
  }, [pathname]);

  useEffect(() => {
    for (const item of navItems) router.prefetch(item.href);
  }, [router]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setUserMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!isDashboardPage) return;
    const ids = navItems.map((item) => item.id);
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (sections.length === 0) return;
    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        if (isClickScrollingRef.current) return;
        let bestId: SectionId | null = null;
        let bestRatio = 0;
        for (const section of sections) {
          const ratio = ratios.get(section.id) ?? 0;
          if (ratio > bestRatio) { bestRatio = ratio; bestId = section.id as SectionId; }
        }
        if (bestId && bestRatio > 0.2) {
          setActiveId((prev) => (prev === bestId ? prev : bestId));
          return;
        }
        const offset = 140;
        let current: SectionId = "dashboard-home";
        for (const section of sections) {
          const rect = section.getBoundingClientRect();
          if (rect.top <= offset && rect.bottom > offset) { current = section.id as SectionId; break; }
        }
        setActiveId((prev) => (prev === current ? prev : current));
      },
      { root: null, threshold: [0.2, 0.35, 0.5, 0.65], rootMargin: "-15% 0px -45% 0px" },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [isDashboardPage]);

  useEffect(() => {
    return () => { if (clickScrollTimeoutRef.current) window.clearTimeout(clickScrollTimeoutRef.current); };
  }, []);

  const scrollToSection = (id: SectionId) => {
    const el = document.getElementById(id);
    if (!el) return;
    isClickScrollingRef.current = true;
    setActiveId(id);
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    if (clickScrollTimeoutRef.current) window.clearTimeout(clickScrollTimeoutRef.current);
    clickScrollTimeoutRef.current = window.setTimeout(() => { isClickScrollingRef.current = false; }, 500);
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, item: (typeof navItems)[number]) => {
    if (isDashboardPage) {
      e.preventDefault();
      scrollToSection(item.id);
      window.history.replaceState(null, "", `#${item.id}`);
      return;
    }
    e.preventDefault();
    router.push(`/dashboard#${item.id}`);
  };

  useEffect(() => {
    if (!isDashboardPage) return;
    const hash = window.location.hash.replace("#", "") as SectionId;
    if (!hash) return;
    const match = navItems.find((n) => n.id === hash);
    if (!match) return;
    window.requestAnimationFrame(() => { scrollToSection(match.id); });
  }, [isDashboardPage]);

  return (
    <div className={styles.page} data-theme={theme}>
      <div className={styles.shell}>
        <header className={styles.topNav}>
          <div className={styles.navGlow} aria-hidden="true" />
          <div className={styles.topNavLeft}>
            <div className={styles.userMenuWrap} ref={userMenuRef}>
              <button
                type="button"
                className={styles.loginBtn}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((v) => !v)}
              >
                <LogIn size={15} aria-hidden="true" />
                <span className={styles.loginBtnText}>Login</span>
              </button>
              {userMenuOpen ? (
                <div className={styles.avatarMenu} role="menu" aria-label="User menu">
                  <button type="button" role="menuitem" className={styles.projectMenuItem} onClick={() => setUserMenuOpen(false)}><User size={14} aria-hidden="true" /> Profile</button>
                  <button type="button" role="menuitem" className={styles.projectMenuItem} onClick={() => setUserMenuOpen(false)}><Settings size={14} aria-hidden="true" /> Settings</button>
                </div>
              ) : null}
            </div>
          </div>

          <div className={styles.topNavCenter}>
            <Link href="/dashboard" className={styles.brand} aria-label="Caption Studios dashboard" onClick={(e) => handleNavClick(e, navItems[0])}>
              <span className={styles.brandName}>caption<span className={styles.brandAccent}>studios</span></span>
            </Link>
          </div>

          <div className={styles.topNavRight}>
            <button
              type="button"
              className={styles.themeToggle}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-pressed={theme === "light"}
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main className={`${styles.content} ${isDashboardPage ? styles.contentScrollSpy : ""}`}>
          {children}
        </main>

        <nav className={styles.mobileTabBar} aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeId === item.id;
            return (
              <Link key={item.id} href={`${item.href}#${item.id}`} prefetch onMouseEnter={() => router.prefetch(item.href)} onClick={(e) => handleNavClick(e, item)} className={`${styles.mobileTab} ${active ? styles.mobileTabActive : ""}`} aria-current={active ? "true" : undefined} aria-label={item.label} title={item.label}>
                <Icon size={20} aria-hidden="true" />
                <span className={styles.mobileTabLabel}>{item.label === "My Projects" ? "Projects" : item.label === "Sample Videos" ? "Samples" : item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
