"use client";

import { BookOpen, Mail, MessageCircleQuestion } from "lucide-react";
import { DashboardBackLink } from "./DashboardBackLink";
import styles from "./Dashboard.module.css";

const faqs = [
  { q: "How do I create captions?", a: "Go to Dashboard, upload a video/audio file, then generate captions in the editor. You can edit text, timing, style, and export." },
  { q: "Do sample videos use AI credits?", a: "No. Sample projects open with pre-generated captions and never call Sarvam transcription or generation APIs." },
  { q: "Will my draft be saved?", a: "Yes. Upload projects autosave locally in this browser (captions, style, timing, template, and settings). You can resume from Recent Projects/My Projects." },
  { q: "Why can't I resume on another device?", a: "This build stores drafts/media locally in the browser. Cloud accounts/sync are not configured." },
];

export function SupportPage() {
  return (
    <>
      <DashboardBackLink />
      <section className={styles.welcome}>
        <p className={styles.eyebrow}>Support</p>
        <h1 className={styles.heading}>Help & Support</h1>
        <p className={styles.subheading}>Guides and answers for common Caption Studios workflows.</p>
      </section>

      <section className={styles.section} aria-label="Help and support">
        <div className={styles.settingsGrid}>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}><BookOpen size={16} aria-hidden="true" style={{ verticalAlign: "text-bottom" }} /> Documentation</h2>
            <p className={styles.cardDesc}>Use Dashboard to upload media, My Projects to manage drafts, and Sample Videos to explore pre-captioned demos. Export from the editor when ready.</p>
          </div>
          <div className={styles.settingsCard}>
            <h2 className={styles.settingsCardTitle}><Mail size={16} aria-hidden="true" style={{ verticalAlign: "text-bottom" }} /> Contact</h2>
            <p className={styles.cardDesc}>Add your support email/contact link here when a support channel is configured.</p>
          </div>
        </div>

        <div className={styles.faqList}>
          {faqs.map((item) => (
            <details key={item.q} className={styles.faqItem}>
              <summary className={styles.faqQuestion}><MessageCircleQuestion size={16} aria-hidden="true" /> {item.q}</summary>
              <p className={styles.faqAnswer}>{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
