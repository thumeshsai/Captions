"use client";

import dynamic from "next/dynamic";
import { DeferredSection } from "@/components/dashboard/DeferredSection";
import styles from "@/components/dashboard/Dashboard.module.css";

const SampleEditorSection = dynamic(() => import("@/components/dashboard/SampleEditorSection").then((m) => m.SampleEditorSection), { ssr: false });

export default function DashboardSamplesRoute() {
  return (
    <div className={styles.scrollPage}>
      <section id="sample-editor" className={styles.scrollSection} aria-label="Sample Editor">
        <DeferredSection className={styles.deferSampleEditor} rootMargin="200px 0px">
          <SampleEditorSection />
        </DeferredSection>
      </section>
    </div>
  );
}
