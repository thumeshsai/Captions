"use client";

import dynamic from "next/dynamic";
import { DashboardHome } from "@/components/dashboard/DashboardHome";
import { DeferredSection } from "@/components/dashboard/DeferredSection";
import styles from "@/components/dashboard/Dashboard.module.css";

const ProjectsPage = dynamic(() => import("@/components/dashboard/ProjectsPage").then((m) => m.ProjectsPage), { ssr: false });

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
    </div>
  );
}
