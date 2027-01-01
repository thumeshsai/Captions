"use client";

import { useState, type ReactNode } from "react";
import styles from "./EditorShell.module.css";

type EditorShellProps = {
  topBar: ReactNode;
  leftPanel: ReactNode;
  stage: ReactNode;
  rightPanel: ReactNode;
  bottomPanel: ReactNode;
};

const TABS = [["captions", "Captions"], ["styles", "Styles"]] as const;

export function EditorShell({ topBar, leftPanel, stage, rightPanel, bottomPanel }: EditorShellProps) {
  // Used below 1280px, where one panel shows at a time. Phones use MobileEditor.
  const [tab, setTab] = useState<"captions" | "styles">("captions");

  return (
    <div className={styles.shell} data-tab={tab}>
      <header className={styles.topBar}>{topBar}</header>
      <aside className={styles.leftPanel} aria-label="Captions and settings">
        {leftPanel}
      </aside>
      <section className={styles.stage} aria-label="Preview stage">
        {stage}
      </section>
      <nav className={styles.tabs} aria-label="Editor panels">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      <aside className={styles.rightPanel} aria-label="Style controls">
        {rightPanel}
      </aside>
      <section className={styles.bottomPanel} aria-label="Timeline">
        {bottomPanel}
      </section>
    </div>
  );
}