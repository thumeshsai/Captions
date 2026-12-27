import type { Metadata } from "next";
import Link from "next/link";
import { ContentPageShell } from "@/components/content/ContentPage";
import styles from "@/components/content/ContentPage.module.css";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Captions Studios for support, feedback, or content-related requests.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <ContentPageShell
      eyebrow="Contact"
      title="Get in Touch"
      intro="Have a question, suggestion, or issue while using Captions Studios? We would be happy to hear from you."
    >
      <section className={styles.section} aria-labelledby="contact-categories">
        <h2 id="contact-categories">How we can help</h2>
        <ul className={styles.contactList}>
          <li>General Enquiries</li>
          <li>Technical Support</li>
          <li>Feedback and Suggestions</li>
          <li>Bug Reports</li>
          <li>Copyright and Content Removal Requests</li>
          <li>Privacy-related Requests</li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="contact-details">
        <h2 id="contact-details">Contact details</h2>
        <p>
          Contact email: <a href="mailto:thumeshsaich1896@gmail.com">thumeshsaich1896@gmail.com</a>
        </p>
        <p className={styles.muted}>
          For the fastest response, include a clear subject and any relevant details in your message.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="copyright-removal">
        <h2 id="copyright-removal">Copyright and content removal requests</h2>
        <p>
          If you are a copyright owner or an authorized representative and believe content related to Captions Studios
          infringes your rights, please send a removal request to <a href="mailto:thumeshsaich1896@gmail.com">thumeshsaich1896@gmail.com</a>.
        </p>
        <p>Please include the following information so the request can be reviewed:</p>
        <ul>
          <li>Your name and contact email.</li>
          <li>A description of the copyrighted work.</li>
          <li>The location or details of the content being reported.</li>
          <li>Evidence of ownership or authorization to act on behalf of the owner.</li>
          <li>A statement explaining why you believe the content infringes your rights.</li>
          <li>A good-faith statement that the information you provide is accurate.</li>
        </ul>
        <p className={styles.muted}>
          Requests are reviewed before any action is taken. For more details, see the{" "}
          <Link href="/terms">Terms of Service</Link>.
        </p>
      </section>
    </ContentPageShell>
  );
}
