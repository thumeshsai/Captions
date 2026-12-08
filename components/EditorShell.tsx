"use client";

import type { ReactNode } from "react";
import styles from "./EditorShell.module.css";

type EditorShellProps = {
  topBar: ReactNode;
  leftPanel: ReactNode;
  stage: ReactNode;
  rightPanel: ReactNode;
  bottomPanel: ReactNode;
};

export function EditorShell({ topBar, leftPanel, stage, rightPanel, bottomPanel }: EditorShellProps) {
  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>{topBar}</header>
      <aside className={styles.leftPanel} aria-label="Captions and settings">
        {leftPanel}
      </aside>
      <section className={styles.stage} aria-label="Preview stage">
        {stage}
      </section>
      <aside className={styles.rightPanel} aria-label="Style controls">
        {rightPanel}
      </aside>
      <section className={styles.bottomPanel} aria-label="Timeline">
        {bottomPanel}
      </section>
    </div>
  );
}
