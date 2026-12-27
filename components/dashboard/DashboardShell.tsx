"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Show, UserButton } from "@clerk/nextjs";
import { Film, FolderOpen, LayoutDashboard, Moon, Sun, Zap } from "lucide-react";
import { ProjectStorageScope } from "@/components/ProjectStorageScope";
import { DashboardFooter } from "./DashboardFooter";
import { fetchCredits, type CreditsState } from "@/lib/credits/client";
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
  const isClickScrollingRef = useRef(false);
  const clickScrollTimeoutRef = useRef<number | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [credits, setCredits] = useState<CreditsState | null>(null);
  const [creditsOpen, setCreditsOpen] = useState(false);
  useEffect(() => {
    const saved = window.localStorage.getItem("captionstudio-theme");
    if (saved === "light" || saved === "dark") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate theme from localStorage after mount to avoid SSR mismatch
      setTheme(saved);
    }
  }, []);

  const isDashboardPage = pathname === "/dashboard";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("captionstudio-theme", theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    void fetchCredits().then((value) => { if (mounted) setCredits(value); });
    const onCredits = (e: Event) => {
      const detail = (e as CustomEvent<CreditsState>).detail;
      if (detail && typeof detail.remaining === "number") setCredits(detail);
    };
    window.addEventListener("captionstudio:credits", onCredits);
    return () => {
      mounted = false;
      window.removeEventListener("captionstudio:credits", onCredits);
    };
  }, []);

  useEffect(() => {
    if (!creditsOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-credits-wrap="true"]')) return;
      setCreditsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setCreditsOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [creditsOpen]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflowY;
    const prevBodyOverflow = body.style.overflowY;
    const prevHtmlHeight = html.style.height;
    const prevBodyHeight = body.style.height;
    html.style.overflowY = "auto";
    body.style.overflowY = "auto";
    html.style.height = "auto";
    body.style.height = "auto";
    return () => {
      html.style.overflowY = prevHtmlOverflow;
      body.style.overflowY = prevBodyOverflow;
      html.style.height = prevHtmlHeight;
      body.style.height = prevBodyHeight;
    };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync active nav from route changes (external navigation)
    setActiveId(getSectionIdFromPath(pathname));
  }, [pathname]);

  useEffect(() => {
    for (const item of navItems) router.prefetch(item.href);
  }, [router]);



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
            <div className={styles.userButtonSlot}>
              <Show when="signed-in">
                <UserButton
                  appearance={{
                    variables: {
                      colorPrimary: "#ffd166",
                      colorBackground: "#151412",
                      colorText: "#fff4ec",
                      colorTextSecondary: "rgba(255,244,236,0.72)",
                      colorDanger: "#ff8a7a",
                      borderRadius: "12px",
                      fontFamily: 'var(--font-manrope), "Manrope", sans-serif',
                    } as Record<string, string>,
                    elements: {
                      avatarBox: { width: "36px", height: "36px" },
                      userButtonTrigger: { outline: "none" },
                      userButtonPopoverCard: { border: "1px solid rgba(255,253,212,0.14)", boxShadow: "0 20px 48px rgba(0,0,0,0.32)" },
                      userButtonPopoverActionButton: { color: "#fff4ec" },
                      userButtonPopoverActionButtonText: { color: "#fff4ec" },
                      userButtonPopoverFooter: { display: "none" },
                    },
                  }}
                />
              </Show>
              <Show when="signed-out">
                <Link href="/sign-in" className={styles.signInHeaderBtn}>Sign in</Link>
              </Show>
            </div>
          </div>

          <div className={styles.topNavCenter}>
            <Link href="/dashboard" className={styles.brand} aria-label="Caption Studios dashboard" onClick={(e) => handleNavClick(e, navItems[0])}>
              <span className={styles.brandName}>caption<span className={styles.brandAccent}>studios</span></span>
            </Link>
          </div>

          <div className={styles.topNavRight}>
            {credits ? (
              <div className={styles.creditsWrap} data-credits-wrap="true">
                <button
                  type="button"
                  className={styles.creditsBtn}
                  onClick={() => setCreditsOpen((v) => !v)}
                  aria-expanded={creditsOpen}
                  aria-haspopup="dialog"
                  aria-label={`${credits.remaining} free credits remaining`}
                >
                  <Zap size={14} aria-hidden="true" />
                  <span className={styles.creditsTextFull}>{credits.remaining} Free Credit{credits.remaining === 1 ? "" : "s"}</span>
                  <span className={styles.creditsTextShort}>{credits.remaining}</span>
                </button>
                {creditsOpen ? (
                  <div className={styles.creditsPopover} role="dialog" aria-label="Free credits">
                    <p className={styles.creditsPopoverTitle}>Free credits</p>
                    <div className={styles.creditsRow}><span>Total free credits</span><strong>{credits.total}</strong></div>
                    <div className={styles.creditsRow}><span>Credits used</span><strong>{credits.used}</strong></div>
                    <div className={styles.creditsRow}><span>Credits remaining</span><strong>{credits.remaining}</strong></div>
                    <div className={styles.creditsRow}><span>Used per generation</span><strong>1 credit</strong></div>
                    <p className={styles.creditsNote}>You get 3 free credits. 1 credit is used for each new caption generation (including regenerate or a new language/style generation). Editing, styling, previewing, and exporting existing captions are free.</p>
                  </div>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              className={styles.themeToggle}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-pressed={theme === "light"}
              onClick={() => {
                const root = document.documentElement;
                root.classList.add("theme-transition");
                setTheme((t) => (t === "dark" ? "light" : "dark"));
                window.setTimeout(() => root.classList.remove("theme-transition"), 360);
              }}
            >
              {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main className={`${styles.content} ${isDashboardPage ? styles.contentScrollSpy : ""}`}>
          <ProjectStorageScope allowAnonymous>{children}</ProjectStorageScope>
        </main>

        <DashboardFooter variant="compact" />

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