"use client";

import dynamic from "next/dynamic";
import { DashboardHome } from "@/components/dashboard/DashboardHome";
import { DeferredSection } from "@/components/dashboard/DeferredSection";
import styles from "@/components/dashboard/Dashboard.module.css";

const ProjectsPage = dynamic(() => import("@/components/dashboard/ProjectsPage").then((m) => m.ProjectsPage), { ssr: false });
const SampleReelsCarousel = dynamic(() => import("@/components/dashboard/SampleReelsCarousel").then((m) => m.SampleReelsCarousel), { ssr: false });
const SampleEditorSection = dynamic(() => import("@/components/dashboard/SampleEditorSection").then((m) => m.SampleEditorSection), { ssr: false });

export default function DashboardRoutePage() {
  return (
    <div className={styles.scrollPage}>
      <section id="dashboard-home" className={styles.scrollSection} aria-label="Dashboard home">
        <DashboardHome />
      </section>
      <section id="my-projects" className={styles.scrollSection} aria-label="My Projects">
        <DeferredSection className={styles.deferProjects} rootMargin="300px 0px">
          <ProjectsPage />
        </DeferredSection>
      </section>
      <section id="sample-videos" className={styles.scrollSection} aria-label="Sample Videos">
        <DeferredSection className={styles.deferCarousel} rootMargin="400px 0px">
          <SampleReelsCarousel />
        </DeferredSection>
      </section>
      <section id="sample-editor" className={styles.scrollSection} aria-label="Sample Editor">
        <DeferredSection className={styles.deferSampleEditor} rootMargin="400px 0px">
          <SampleEditorSection />
        </DeferredSection>
      </section>
    </div>
  );
}
