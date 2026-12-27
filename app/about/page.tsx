import type { Metadata } from "next";
import { ContentPageShell } from "@/components/content/ContentPage";
import styles from "@/components/content/ContentPage.module.css";

export const metadata: Metadata = {
  title: "About",
  description: "Learn what Captions Studios offers for multilingual video captions.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <ContentPageShell
      eyebrow="About"
      title="About Captions Studios"
      intro="Captions Studios helps creators make their videos more accessible through multilingual captions. It provides a simple workspace to create, translate, edit, and export captions for video content."
    >
      <section className={styles.section} aria-labelledby="about-features">
        <h2 id="about-features">What you can do</h2>
        <h3>Multilingual Captions</h3>
        <p>Create captions in different supported languages and writing styles.</p>

        <h3>Language and Style Options</h3>
        <p>Work with native scripts, Roman writing, English, and mixed-language captions where supported.</p>

        <h3>Caption Translation</h3>
        <p>Translate captions into other supported languages without unnecessarily repeating the original transcription process.</p>

        <h3>Caption Editing</h3>
        <p>Review, correct, and customize captions to match the video content.</p>

        <h3>Video Preview</h3>
        <p>Preview videos alongside their captions while editing.</p>

        <h3>Caption Export</h3>
        <p>Download captions in supported formats, including SRT and VTT.</p>
      </section>

      <section className={styles.section} aria-labelledby="about-mission">
        <h2 id="about-mission">Our mission</h2>
        <p>Make video content easier to understand and accessible to people across different languages.</p>
      </section>
    </ContentPageShell>
  );
}
