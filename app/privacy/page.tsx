import type { Metadata } from "next";
import Link from "next/link";
import { ContentPageShell } from "@/components/content/ContentPage";
import styles from "@/components/content/ContentPage.module.css";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy for Captions Studios.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <ContentPageShell
      eyebrow="Legal"
      title="Privacy Policy"
      intro="This Privacy Policy explains how Captions Studios collects, uses, stores, and protects information when users access the platform."
    >
      <section className={styles.section} aria-labelledby="privacy-collect">
        <h2 id="privacy-collect">1. Information we collect</h2>
        <h3>Account and profile information</h3>
        <p>When you create or use an account, we may collect account and profile information needed to sign you in and manage your account.</p>
        <h3>Information you provide</h3>
        <p>We collect information you choose to provide, such as project names, caption edits, support requests, and messages you send to us.</p>
        <h3>Uploaded videos and audio</h3>
        <p>When you use Captions Studios, you may select video or audio files from your device. Your original media file is used on your device for preview and editing. When you request caption generation, short audio portions are sent for transcription processing.</p>
        <h3>Generated captions and saved projects</h3>
        <p>We handle captions, transcript text, timing edits, style choices, and project details you create or save while using the service.</p>
        <h3>Basic usage information</h3>
        <p>We may receive basic technical information needed to operate the service, such as browser/app requests, error information, and account session information. <span className={styles.placeholder}>[Confirm any analytics or additional usage data collected before publishing.]</span></p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-use">
        <h2 id="privacy-use">2. How we use information</h2>
        <ul>
          <li>Provide caption creation, editing, translation, preview, and export features.</li>
          <li>Manage user accounts and sign-in.</li>
          <li>Save and retrieve projects where supported.</li>
          <li>Improve platform functionality and fix issues.</li>
          <li>Respond to support, privacy, and content-related requests.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="privacy-content">
        <h2 id="privacy-content">3. Uploaded content</h2>
        <p>Your original uploaded video or audio file stays on your device during normal editing and preview. When you ask Captions Studios to generate captions, short audio portions are sent securely for transcription processing.</p>
        <p>Project details and caption drafts may be saved in your browser on this device. If account-linked online workspace storage is available in your deployment, project information may also be saved to that workspace so it can be accessed with your account.</p>
        <p className={styles.placeholder}>[Confirm whether uploaded media files, generated audio chunks, or transcripts are stored by any connected service, and for how long.]</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-storage">
        <h2 id="privacy-storage">4. Data storage and security</h2>
        <p>Captions Studios uses browser storage on your device for local project data and media needed for editing. Where configured, account-linked project data may also be stored in online workspace storage.</p>
        <p>We take reasonable steps to protect information, but no method of storage or transmission over the internet is completely secure. We cannot promise absolute security.</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-sharing">
        <h2 id="privacy-sharing">5. Data sharing</h2>
        <p>We may share information with external services only as needed to provide platform functionality, such as account sign-in, caption processing, and (where enabled) online project storage. We do not sell your personal information.</p>
        <p className={styles.placeholder}>[Confirm whether any additional third-party services receive data before publishing.]</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-retention">
        <h2 id="privacy-retention">6. Data retention</h2>
        <p>Project data stored in your browser remains there until you delete it, clear browser storage, or remove it through the app where available. Account-linked online project data, if used, is kept as needed to provide the workspace unless deleted or removed according to the configured service behavior.</p>
        <p className={styles.placeholder}>[Add the actual retention period for account-linked projects, support messages, and any server-side records.]</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-deletion">
        <h2 id="privacy-deletion">7. Data deletion</h2>
        <p>You can delete projects from within Captions Studios where that option is available. Deleting a project removes its local project data from the app&apos;s browser storage on that device.</p>
        <p>If you need help deleting account information or account-linked data that cannot be removed from inside the app, contact us using the details on the <Link href="/contact">Contact</Link> page. We can only delete data that the application and its configured services are able to remove.</p>
        <p className={styles.placeholder}>[Add the verified account/data deletion request process and response time.]</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-cookies">
        <h2 id="privacy-cookies">8. Cookies and similar technologies</h2>
        <p>Captions Studios may use cookies, local browser storage, and similar technologies to keep you signed in, remember preferences, and store project data on your device. You can control cookies and browser storage through your browser settings, but some features may not work properly if you disable them.</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-rights">
        <h2 id="privacy-rights">9. User rights</h2>
        <p>You may request access to, correction of, or deletion of personal information you have provided, subject to applicable law and the information we can reasonably locate and remove. To make a request, use the <Link href="/contact">Contact</Link> page.</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-children">
        <h2 id="privacy-children">10. Children&apos;s privacy</h2>
        <p>Captions Studios is not intended for use in a way that knowingly collects personal information from children without appropriate permission. If you believe a child has provided personal information through the platform, please contact us so we can review the request.</p>
        <p className={styles.placeholder}>[Confirm the intended age policy and any age-restriction requirements before publishing.]</p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-updates">
        <h2 id="privacy-updates">11. Policy updates</h2>
        <p>We may update this Privacy Policy from time to time. When we do, we will update the revised date shown on this page.</p>
        <p className={styles.meta}>Last updated: <span className={styles.placeholder}>[Add last updated date]</span></p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-contact">
        <h2 id="privacy-contact">12. Contact us</h2>
        <p>For privacy-related requests, please use the <Link href="/contact">Contact</Link> page.</p>
        <p>Privacy contact: <a href="mailto:thumeshsaich1896@gmail.com">thumeshsaich1896@gmail.com</a></p>
      </section>
    </ContentPageShell>
  );
}
