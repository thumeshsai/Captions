"use client";

import { Show, SignInButton } from "@clerk/nextjs";
import { useState } from "react";
import { DashboardBackLink } from "./DashboardBackLink";
import styles from "./Dashboard.module.css";

export function SettingsPage() {
  const [theme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    const saved = window.localStorage.getItem("captionstudio-theme");
    return saved === "light" || saved === "dark" ? saved : "dark";
  });

  return (
    <>
      <DashboardBackLink />
      <section className={styles.welcome}>
        <p className={styles.eyebrow}>Workspace</p>
        <h1 className={styles.heading}>Settings</h1>
        <p className={styles.subheading}>Manage your account and editor preferences for this workspace.</p>
      </section>

      <section className={styles.section} aria-label="Settings">
        <div className={styles.settingsGrid}>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Account</h2>
            <Show when="signed-in">
              <p className={styles.cardDesc}>You are signed in. Use the profile button in the top-left header to manage your account or sign out.</p>
            </Show>
            <Show when="signed-out">
              <p className={styles.cardDesc}>You are browsing in public preview mode. Sign in to upload, generate captions, edit in the main editor, and export.</p>
              <div style={{ marginTop: 12 }}>
                <SignInButton mode="modal">
                  <button type="button" className={styles.primaryBtn}>Sign in</button>
                </SignInButton>
              </div>
            </Show>
          </div>

          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Appearance</h2>
            <p className={styles.cardDesc}>Current theme: <strong style={{ color: "var(--text)" }}>{theme === "dark" ? "Dark (Gold & Obsidian)" : "Light"}</strong>. Use the theme toggle in the header to switch. Your preference is saved in this browser.</p>
          </div>

          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Projects & storage</h2>
            <p className={styles.cardDesc}>Project drafts and media are saved locally in this browser (localStorage/IndexedDB) for the signed-in account scope. Server-side project sync requires the deployment to be configured with Upstash Redis credentials; if not configured, local storage remains the fallback.</p>
          </div>

          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Editor & transcription</h2>
            <p className={styles.cardDesc}>Caption style, font, position, output style, and timing edits are saved per project. Transcription/generation uses the configured Sarvam API on the server and requires sign-in. Sample projects open local caption JSON and do not call AI.</p>
          </div>
        </div>
      </section>
    </>
  );
}
