"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import styles from "./error.module.css";

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

export default function Error({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className={styles.wrap}>
      <div className={styles.card} role="alert">
        <span className={styles.icon} aria-hidden="true">
          <TriangleAlert size={22} />
        </span>
        <h1>Something went wrong</h1>
        <p>
          The studio hit an unexpected error. Your settings are safe; try rendering the page again.
        </p>
        <button type="button" className={styles.retry} onClick={retry}>
          <RotateCcw size={14} /> Try again
        </button>
      </div>
    </main>
  );
}
