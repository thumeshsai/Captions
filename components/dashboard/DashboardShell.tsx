"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Clock, Film, FolderOpen, HelpCircle, LayoutDashboard } from "lucide-react";
import styles from "./Dashboard.module.css";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/projects", label: "My Projects", icon: FolderOpen },
  { href: "/dashboard/samples", label: "Sample Videos", icon: Film },
  { href: "/dashboard/support", label: "Help", icon: HelpCircle },
] as const;

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [activeHref, setActiveHref] = useState(pathname);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setActiveHref(pathname);
  }

  useEffect(() => {
    for (const item of navItems) router.prefetch(item.href);
  }, [router]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.topNav}>
          <div className={styles.navGlow} aria-hidden="true" />
          <div className={styles.topNavLeft}>
            <Link href="/dashboard" className={styles.brand} aria-label="Caption Studios dashboard">
              <span className={styles.brandName}>
                caption<span className={styles.brandAccent}>studios</span>
              </span>
            </Link>
          </div>

          <nav className={styles.pillNav} aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(activeHref, item.href, "exact" in item ? item.exact : false);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  onMouseEnter={() => router.prefetch(item.href)}
                  onClick={() => setActiveHref(item.href)}
                  className={`${styles.pillNavItem} ${active ? styles.pillNavItemActive : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={15} className={styles.pillNavIcon} aria-hidden="true" />
                  <span className={styles.pillNavLabel}>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className={styles.topNavRight}>
            <div className={styles.usagePill} aria-label="Usage">
              <Clock size={14} aria-hidden="true" />
              <span className={styles.usagePillText}>Usage</span>
            </div>
            <div className={styles.avatarWrap} ref={menuRef}>
              <button
                type="button"
                className={styles.avatar}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Account menu"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span aria-hidden="true">CS</span>
              </button>
              {menuOpen ? (
                <div className={styles.avatarMenu} role="menu" aria-label="Account">
                  <div className={styles.avatarMenuMeta} role="none">
                    <span className={styles.avatarMenuLabel}>Workspace</span>
                    <span className={styles.avatarMenuValue}>Local</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className={`${styles.content} ${pathname === "/dashboard" ? styles.contentHome : ""}`}>
          {children}
        </main>

        <nav className={styles.mobileTabBar} aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(activeHref, item.href, "exact" in item ? item.exact : false);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                onMouseEnter={() => router.prefetch(item.href)}
                onClick={() => setActiveHref(item.href)}
                className={`${styles.mobileTab} ${active ? styles.mobileTabActive : ""}`}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
              >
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
