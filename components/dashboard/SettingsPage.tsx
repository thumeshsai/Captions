"use client";

import styles from "./Dashboard.module.css";

export function SettingsPage() {
  return (
    <>
      <section className={styles.welcome}>
        <p className={styles.eyebrow}>Workspace</p>
        <h1 className={styles.heading}>Settings</h1>
        <p className={styles.subheading}>Manage editor preferences for this workspace.</p>
      </section>

      <section className={styles.section} aria-label="Settings">
        <div className={styles.settingsGrid}>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Account</h2>
            <p className={styles.cardDesc}>Caption Studios currently runs as a local workspace in this browser. Account sign-in and cloud sync are not configured in this build.</p>
          </div>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Editor preferences</h2>
            <p className={styles.cardDesc}>Caption style, font, position, output style, and timing edits are saved automatically per project and restored when you resume editing.</p>
          </div>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Default caption style</h2>
            <p className={styles.cardDesc}>Default template is currently <strong style={{ color: "#F5F1E8" }}>Punch Box</strong>. You can change templates inside the editor; project-specific choices are saved with each draft.</p>
          </div>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}>Language & transcription</h2>
            <p className={styles.cardDesc}>Transcription uses the configured Sarvam API key on the server. Sample projects never call AI transcription/generation.</p>
          </div>
        </div>
      </section>
    </>
  );
}
