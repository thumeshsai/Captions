import type { Metadata } from "next";
import Link from "next/link";
import { ContentPageShell } from "@/components/content/ContentPage";
import styles from "@/components/content/ContentPage.module.css";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for Captions Studios.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <ContentPageShell
      eyebrow="Legal"
      title="Terms of Service"
      intro="These Terms of Service explain the conditions for accessing and using Captions Studios. By using the platform, you agree to follow these terms."
    >
      <section className={styles.section} aria-labelledby="terms-acceptance">
        <h2 id="terms-acceptance">1. Acceptance of terms</h2>
        <p>By accessing or using Captions Studios, you agree to these Terms of Service. If you do not agree, please do not use the platform.</p>
      </section>

      <section className={styles.section} aria-labelledby="terms-use">
        <h2 id="terms-use">2. Use of the platform</h2>
        <p>You may use Captions Studios for lawful purposes to create, edit, translate, and export captions for content you have the right to use.</p>
        <p>You must not:</p>
        <ul>
          <li>Use the platform in a way that violates applicable laws or the rights of others.</li>
          <li>Upload or process content you do not have permission to use.</li>
          <li>Attempt to disrupt, misuse, or gain unauthorized access to the platform or other users&apos; accounts.</li>
          <li>Use the platform to distribute unlawful, infringing, or harmful content.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="terms-accounts">
        <h2 id="terms-accounts">3. User accounts</h2>
        <p>You are responsible for maintaining the security of your account and for activity that happens under your account. You are also responsible for providing accurate account information.</p>
      </section>

      <section className={styles.section} aria-labelledby="terms-content">
        <h2 id="terms-content">4. Uploaded content and ownership</h2>
        <ul>
          <li>You retain ownership of the original content you upload.</li>
          <li>You must have the necessary rights or permissions to upload and process your content.</li>
          <li>You are responsible for ensuring that your content does not violate copyright or other legal rights.</li>
          <li>Captions Studios does not claim ownership of your original content.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="terms-copyright">
        <h2 id="terms-copyright">5. Copyright and intellectual property protection</h2>
        <p>Captions Studios respects the intellectual property rights of authors, creators, publishers, and copyright owners.</p>
        <ul>
          <li>Do not upload, share, or distribute content without the required rights or permissions.</li>
          <li>Do not use the platform to distribute copyrighted material unlawfully.</li>
          <li>Copyright owners may contact us to report potentially infringing content.</li>
          <li>We will review legitimate complaints and take appropriate action.</li>
          <li>Appropriate action may include removing content, restricting access, or suspending accounts involved in repeated or serious violations.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="terms-removal">
        <h2 id="terms-removal">6. Copyright and content removal requests</h2>
        <p>If you believe content available through Captions Studios infringes your copyright, you can submit a removal request through the <Link href="/contact">Contact</Link> page.</p>
        <p>A copyright owner or authorized representative should provide:</p>
        <ul>
          <li>Full name and contact details.</li>
          <li>Identification of the copyrighted work.</li>
          <li>Details or location of the allegedly infringing content.</li>
          <li>Evidence of ownership or authorization to act on behalf of the owner.</li>
          <li>An explanation of the alleged infringement.</li>
          <li>A good-faith statement that the information provided is accurate.</li>
        </ul>
        <h3>Review process</h3>
        <ul>
          <li>We will acknowledge and review the request.</li>
          <li>We may request additional information if necessary.</li>
          <li>We will assess whether the claim is valid.</li>
          <li>We may remove or restrict access to infringing content when appropriate.</li>
          <li>We may notify the relevant user when appropriate and legally permitted.</li>
        </ul>
        <p className={styles.muted}>Not every request will result in automatic removal. Requests are reviewed before action is taken.</p>
      </section>

      <section className={styles.section} aria-labelledby="terms-accuracy">
        <h2 id="terms-accuracy">7. Caption accuracy and user responsibility</h2>
        <ul>
          <li>Captions may contain errors or omissions.</li>
          <li>You should review and correct captions before publishing or distributing them.</li>
          <li>You are responsible for the final content you export or share.</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="terms-availability">
        <h2 id="terms-availability">8. Availability and limitations</h2>
        <p>We aim to keep Captions Studios available and reliable, but we cannot guarantee uninterrupted or error-free service. Features may change, be limited, or become unavailable from time to time.</p>
      </section>

      <section className={styles.section} aria-labelledby="terms-suspension">
        <h2 id="terms-suspension">9. Account suspension and termination</h2>
        <p>We may restrict or suspend access to the platform, or terminate accounts, when reasonably necessary for security, legal compliance, protection of rights, or repeated or serious violations of these terms.</p>
      </section>

      <section className={styles.section} aria-labelledby="terms-changes">
        <h2 id="terms-changes">10. Changes to the terms</h2>
        <p>We may update these Terms of Service from time to time. When we do, we will update the revised date shown on this page. Continued use of the platform after changes take effect means you accept the updated terms.</p>
        <p className={styles.meta}>Last updated: <span className={styles.placeholder}>[Add last updated date]</span></p>
      </section>

      <section className={styles.section} aria-labelledby="terms-contact">
        <h2 id="terms-contact">11. Contact information</h2>
        <p>For questions about these terms or to submit a copyright/content removal request, please use the <Link href="/contact">Contact</Link> page.</p>
        <p>Contact: <a href="mailto:thumeshsaich1896@gmail.com">thumeshsaich1896@gmail.com</a></p>
      </section>
    </ContentPageShell>
  );
}
