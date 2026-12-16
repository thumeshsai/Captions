import { DashboardHome } from "@/components/dashboard/DashboardHome";
import { ProjectsPage } from "@/components/dashboard/ProjectsPage";
import { SampleReelsCarousel } from "@/components/dashboard/SampleReelsCarousel";
import { SampleEditorSection } from "@/components/dashboard/SampleEditorSection";
import styles from "@/components/dashboard/Dashboard.module.css";

export default function DashboardRoutePage() {
  return (
    <div className={styles.scrollPage}>
      <section id="dashboard-home" className={styles.scrollSection} aria-label="Dashboard home">
        <DashboardHome />
      </section>
      <section id="my-projects" className={styles.scrollSection} aria-label="My Projects">
        <ProjectsPage />
      </section>
      <section id="sample-videos" className={styles.scrollSection} aria-label="Sample Videos">
        <SampleReelsCarousel />
      </section>
      <section id="sample-editor" className={styles.scrollSection} aria-label="Sample Editor">
        <SampleEditorSection />
      </section>
    </div>
  );
}
