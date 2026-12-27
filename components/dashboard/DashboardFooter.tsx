"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./Dashboard.module.css";

type FooterLink = { label: string; href?: string; external?: boolean };

const FOOTER_LINKS: FooterLink[] = [
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Service", href: "/terms" },
];

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

function formatFooterDateTime(date: Date) {
  return {
    dateLabel: dateFormatter.format(date),
    timeLabel: timeFormatter.format(date),
    iso: date.toISOString(),
  };
}

export function DashboardFooter({ variant = "full" }: { variant?: "full" | "compact" }) {
  const [revealed, setRevealed] = useState(false);
  const [now, setNow] = useState<ReturnType<typeof formatFooterDateTime> | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const update = () => setNow(formatFooterDateTime(new Date()));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (variant === "compact") {
    return (
      <footer className={`${styles.brandFooterCompact} ${revealed ? styles.brandFooterVisible : ""}`} aria-label="CaptionStudio footer">
        <div className={styles.brandFooterCompactInner}>
          <Link href="/dashboard" className={styles.brandFooterCompactBrand} aria-label="CaptionStudio">
            <span className={styles.brandFooterWordmarkCaption}>Caption</span>
            <span className={styles.brandFooterWordmarkStudio}>Studio</span>
          </Link>
          <p className={styles.brandFooterCompactMeta}>
            <span>Made by <span className={styles.brandFooterAuthor}>Thumesh Sai</span></span>
            <span className={styles.brandFooterClockSep} aria-hidden="true"> · </span>
            <span>© {new Date().getFullYear()} Captions Studios</span>
          </p>
        </div>
      </footer>
    );
  }

  return (
    <footer
      className={`${styles.brandFooter} ${revealed ? styles.brandFooterVisible : ""}`}
      aria-label="CaptionStudio footer"
    >
      <div className={styles.brandFooterInner}>
        <div className={styles.brandFooterReveal}>
          <p className={styles.brandFooterKicker}>Create, edit and export multilingual captions.</p>
          <div className={styles.brandFooterWordmarkWrap} aria-label="CaptionStudio">
            <h2 className={styles.brandFooterWordmark}>
              <span className={styles.brandFooterWordmarkCaption}>Caption</span>
              <span className={styles.brandFooterWordmarkStudio}>Studio</span>
            </h2>
          </div>
        </div>

        <div className={styles.brandFooterDivider} aria-hidden="true" />

        <div className={styles.brandFooterBottom}>
          <nav className={styles.brandFooterNav} aria-label="Footer links">
            {FOOTER_LINKS.map((item) =>
              item.href ? (
                <Link key={item.label} href={item.href} className={styles.brandFooterLink}>
                  {item.label}
                </Link>
              ) : (
                <span key={item.label} className={styles.brandFooterTextLink} aria-disabled="true">
                  {item.label}
                </span>
              ),
            )}
          </nav>
          <div className={styles.brandFooterMeta}>
            <p className={styles.brandFooterAttribution}>
              Made by <span className={styles.brandFooterAuthor}>Thumesh Sai</span>
            </p>
            <p className={styles.brandFooterCopyright}>© {new Date().getFullYear()} Captions Studios. All rights reserved.</p>
            <p className={styles.brandFooterClock} aria-live="off">
              {now ? (
                <>
                  <time dateTime={now.iso}>{now.dateLabel}</time>
                  <span className={styles.brandFooterClockSep} aria-hidden="true"> · </span>
                  <time dateTime={now.iso}>{now.timeLabel} IST</time>
                </>
              ) : (
                <span className={styles.brandFooterClockPlaceholder}>Asia/Kolkata time</span>
              )}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
