import styles from "@/components/dashboard/Dashboard.module.css";

export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <section className={styles.welcome}>
        <div className={styles.skeletonEyebrow} />
        <div className={styles.skeletonHeading} />
        <div className={styles.skeletonSubheading} />
      </section>
      <section className={styles.section} style={{ marginTop: 16 }}>
        <div className={styles.skeletonGrid}>
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
        </div>
      </section>
    </div>
  );
}
