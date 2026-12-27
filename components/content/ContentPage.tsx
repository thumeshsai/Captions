"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { DashboardFooter } from "@/components/dashboard/DashboardFooter";
import styles from "./ContentPage.module.css";

export function ContentPageShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    if (window.localStorage.getItem("captionstudio-theme") === "light") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate theme from localStorage after mount to avoid SSR mismatch
      setTheme("light");
    }
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlHeight = html.style.height;
    const prevBodyHeight = body.style.height;
    html.style.overflow = "auto";
    body.style.overflow = "auto";
    html.style.height = "auto";
    body.style.height = "auto";
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.height = prevHtmlHeight;
      body.style.height = prevBodyHeight;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.dashboardTheme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-transition");
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("captionstudio-theme", next);
    document.documentElement.dataset.dashboardTheme = next;
    window.setTimeout(() => root.classList.remove("theme-transition"), 360);
  };

  return (
    <div className={styles.page} data-theme={theme}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="CaptionStudio home">
            <span className={styles.brandCaption}>Caption</span>
            <span className={styles.brandStudio}>Studio</span>
          </Link>
          <div className={styles.headerActions}>
            <Link className={styles.navLink} href="/dashboard">Dashboard</Link>
            <button
              type="button"
              className={styles.themeToggle}
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.intro}>{intro}</p>
        <div className={styles.content}>{children}</div>
      </main>

      <DashboardFooter />
    </div>
  );
}
