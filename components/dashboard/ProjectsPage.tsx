"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import { deleteProject, readProjects, setProjectHiddenFromRecent, touchProject, upsertProject, writeActiveProject } from "@/lib/projects/storage";
import { deleteProjectMedia, loadMediaSelection } from "@/lib/media/storage";
import { captureVideoFrame } from "@/lib/media/captureVideoFrame";
import type { ProjectRecord } from "@/lib/projects/types";
import styles from "./Dashboard.module.css";

export function ProjectsPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [menuProjectId, setMenuProjectId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<ProjectRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ProjectRecord | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const deleteCancelRef = useRef<HTMLButtonElement | null>(null);
  const dialogTriggerRef = useRef<HTMLElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [thumbMid, setThumbMid] = useState<number>(220);
  const thumbGenRef = useRef<Set<string>>(new Set());

  const reloadProjects = useCallback(() => {
    const next = readProjects()
      .filter((p) => !(p.projectType === "sample" && p.status === "sample"))
      .sort((a, b) => (b.lastEditedAt || b.lastOpenedAt || b.updatedAt).localeCompare(a.lastEditedAt || a.lastOpenedAt || a.updatedAt));
    setProjects(next);
    setMounted(true);
  }, []);

  useEffect(() => {
    queueMicrotask(() => reloadProjects());
    const onFocus = () => reloadProjects();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reloadProjects]);

  // Best-effort thumbnail generation for old projects missing poster.
  useEffect(() => {
    if (!mounted) return;
    const missing = projects.filter((p) => !p.thumbnailDataUrl && p.mediaKind === "video" && !thumbGenRef.current.has(p.projectId));
    if (missing.length === 0) return;
    let cancelled = false;
    const run = async () => {
      let changed = false;
      for (const project of missing) {
        if (cancelled) return;
        thumbGenRef.current.add(project.projectId);
        try {
          const media = await loadMediaSelection(project.projectId);
          if (!media?.blob || cancelled) continue;
          const url = URL.createObjectURL(media.blob);
          try {
            const dataUrl = await captureVideoFrame(url, 1);
            if (!cancelled) {
              upsertProject({ ...project, thumbnailDataUrl: dataUrl, updatedAt: new Date().toISOString() });
              changed = true;
            }
          } finally {
            URL.revokeObjectURL(url);
          }
        } catch {
          // ignore - show placeholder
        }
      }
      if (!cancelled && changed) reloadProjects();
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const useIdle = typeof w.requestIdleCallback === "function";
    const id = useIdle ? w.requestIdleCallback!(() => { void run(); }, { timeout: 1500 }) : window.setTimeout(() => { void run(); }, 400);
    return () => {
      cancelled = true;
      if (useIdle && typeof w.cancelIdleCallback === "function") {
        w.cancelIdleCallback(id);
      } else {
        window.clearTimeout(id);
      }
    };
  }, [mounted, projects, reloadProjects]);

  useEffect(() => {
    if (!menuProjectId) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-project-menu-wrap="true"]')) setMenuProjectId(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuProjectId]);

  useEffect(() => {
    if (renameTarget) {
      const id = window.requestAnimationFrame(() => renameInputRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    }
  }, [renameTarget]);

  useEffect(() => {
    if (deleteTarget) {
      const id = window.requestAnimationFrame(() => deleteCancelRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    }
  }, [deleteTarget]);

  const closeRenameDialog = () => {
    setRenameTarget(null);
    window.requestAnimationFrame(() => dialogTriggerRef.current?.focus());
  };
  const closeDeleteDialog = () => {
    if (actionBusy) return;
    setDeleteTarget(null);
    window.requestAnimationFrame(() => dialogTriggerRef.current?.focus());
  };

  const updateCarouselState = useCallback(() => {
    const el = carouselRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft < maxScrollLeft - 8);
    const firstCard = el.querySelector<HTMLElement>("[data-project-card='true']");
    const thumb = firstCard?.querySelector<HTMLElement>("[data-project-thumb='true']");
    if (firstCard && thumb) {
      const cardRect = firstCard.getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      setThumbMid((thumbRect.top - cardRect.top) + thumbRect.height / 2);
    }
  }, []);

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    updateCarouselState();
    const onScroll = () => updateCarouselState();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => updateCarouselState()) : null;
    ro?.observe(el);
    window.addEventListener("resize", updateCarouselState);
    return () => { el.removeEventListener("scroll", onScroll); ro?.disconnect(); window.removeEventListener("resize", updateCarouselState); };
  }, [mounted, projects.length, updateCarouselState]);

  const openProject = (record: ProjectRecord) => {
    writeActiveProject({
      projectId: record.projectId,
      projectType: record.projectType,
      name: record.name,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      sampleId: record.sampleId,
      fileName: record.fileName,
      mediaKind: record.mediaKind,
      durationSec: record.durationSec,
    });
    touchProject(record);
    router.push("/editor");
  };

  const handleDeleteProject = async (record: ProjectRecord) => {
    setActionBusy(true);
    try {
      deleteProject(record.projectId);
      if (record.projectType === "upload") await deleteProjectMedia(record.projectId);
      setDeleteError(null);
      setDeleteTarget(null);
      setMenuProjectId(null);
      reloadProjects();
      window.requestAnimationFrame(() => dialogTriggerRef.current?.focus());
    } catch {
      setDeleteError("Could not delete this project. Please try again.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleRenameProject = (record: ProjectRecord, nextNameRaw: string) => {
    const nextName = nextNameRaw.trim();
    if (!nextName || nextName === record.name) {
      closeRenameDialog();
      return;
    }
    upsertProject({ ...record, name: nextName, updatedAt: new Date().toISOString(), lastEditedAt: record.lastEditedAt ?? record.updatedAt });
    setRenameTarget(null);
    setMenuProjectId(null);
    reloadProjects();
    window.requestAnimationFrame(() => dialogTriggerRef.current?.focus());
  };

  const scrollCarousel = (dir: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    const cards = Array.from(el.querySelectorAll<HTMLElement>("[data-project-card='true']"));
    if (cards.length === 0) { el.scrollBy({ left: dir * Math.round(el.clientWidth * 0.75), behavior: "smooth" }); return; }
    const cardWidth = cards[0].getBoundingClientRect().width;
    const gap = 16;
    const visibleCount = Math.max(1, Math.floor((el.clientWidth + gap) / (cardWidth + gap)));
    el.scrollBy({ left: dir * visibleCount * (cardWidth + gap), behavior: "smooth" });
  };

  return (
    <>
      <section className={styles.pageHeaderRow}>
        <div>
          <p className={styles.eyebrow}>Library</p>
          <h1 className={styles.heading}>My Projects</h1>
        </div>
        <Link href="/dashboard" className={styles.primaryBtn}>
          <Plus size={16} aria-hidden="true" />
          New project
        </Link>
      </section>

      <section className={`${styles.section} ${styles.projectsSection}`} aria-label="Project library">
        {deleteError ? <div className={styles.emptyState} role="alert"><p className={styles.emptyTitle}>Action failed</p><p>{deleteError}</p></div> : null}

        {!mounted ? (
          <div className={styles.emptyState} aria-busy="true">
            <p className={styles.emptyTitle}>Loading projects...</p>
            <p>Checking your saved drafts on this device.</p>
          </div>
        ) : projects.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>No projects yet</p>
            <p>Upload a reel from the Dashboard to create your first caption project.</p>
            <Link href="/dashboard#dashboard-home" className={styles.primaryBtn} style={{ marginTop: 16, display: "inline-flex" }}>Go to upload</Link>
          </div>
        ) : (
          <div className={styles.projectCarouselWrap}>
            {canScrollLeft ? <div className={`${styles.carouselFade} ${styles.carouselFadeLeft}`} aria-hidden="true" /> : null}
            {canScrollRight ? <div className={`${styles.carouselFade} ${styles.carouselFadeRight}`} aria-hidden="true" /> : null}

            {canScrollLeft ? (
              <button type="button" className={`${styles.carouselEdgeBtn} ${styles.carouselEdgeBtnLeft}`} style={{ top: `${thumbMid}px` }} aria-label="Previous projects" onClick={() => scrollCarousel(-1)}>
                <ChevronLeft size={22} />
              </button>
            ) : null}
            {canScrollRight ? (
              <button type="button" className={`${styles.carouselEdgeBtn} ${styles.carouselEdgeBtnRight}`} style={{ top: `${thumbMid}px` }} aria-label="Next projects" onClick={() => scrollCarousel(1)}>
                <ChevronRight size={22} />
              </button>
            ) : null}

            <div className={styles.projectCarousel} ref={carouselRef} tabIndex={0} aria-label="My projects carousel">
              {projects.map((project) => {
                const isExported = project.projectType !== "sample" && project.status === "exported" && !project.hasUnexportedChanges;
                const statusLabel = isExported ? "Exported" : "Draft";
                const actionLabel = isExported ? "Edit" : "Resume";
                const menuOpen = menuProjectId === project.projectId;
                return (
                  <article key={project.projectId} className={`${styles.projectCard} ${styles.carouselCard}`} data-project-card="true">
                    <div className={styles.projectThumb} data-project-thumb="true">
                      <button type="button" className={styles.projectThumbHit} onClick={() => openProject(project)} aria-label={`Open ${project.name}`}>
                        {project.thumbnailDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={project.thumbnailDataUrl} alt="" className={styles.projectThumbImg} />
                        ) : (
                          <span className={styles.projectThumbFallback} aria-hidden="true">
                            <span className={styles.projectThumbFallbackText}>No preview</span>
                          </span>
                        )}
                        <span className={styles.projectThumbGradient} aria-hidden="true" />
                      </button>

                      <span className={`${styles.projectStatus} ${isExported ? styles.projectStatusExported : styles.projectStatusDraft}`}>{statusLabel}</span>

                      <div className={styles.projectThumbCopy}>
                        <p className={styles.projectName} title={project.name}>{project.name}</p>
                      </div>

                      <div className={styles.projectThumbAction}>
                        <button type="button" className={`${styles.projectOpen} ${isExported ? styles.projectOpenExported : styles.projectOpenDraft}`} onClick={() => openProject(project)}>
                          <span className={styles.projectOpenArrow} aria-hidden="true">→</span>
                          <span>{actionLabel}</span>
                        </button>
                      </div>
                    </div>

                    <div className={styles.projectMenuWrap} data-project-menu-wrap="true">
                      <button type="button" className={styles.projectMenuBtn} aria-label={`Project actions for ${project.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={(e) => { e.stopPropagation(); setMenuProjectId((id) => (id === project.projectId ? null : project.projectId)); }}>
                        <MoreHorizontal size={16} />
                      </button>
                      {menuOpen ? (
                        <div className={styles.projectMenu} role="menu">
                          <button type="button" role="menuitem" className={styles.projectMenuItem} onClick={(e) => { dialogTriggerRef.current = e.currentTarget.closest('[data-project-menu-wrap="true"]')?.querySelector('button') as HTMLElement | null; setRenameTarget(project); setRenameValue(project.name); setMenuProjectId(null); }}><Pencil size={14} aria-hidden="true" /> Rename</button>
                          <button type="button" role="menuitem" className={styles.projectMenuItem} onClick={() => { setProjectHiddenFromRecent(project.projectId, !project.hiddenFromRecent); setMenuProjectId(null); reloadProjects(); }}>
                            <X size={14} aria-hidden="true" /> {project.hiddenFromRecent ? "Restore to Recent" : "Remove from Recent"}
                          </button>
                          <button type="button" role="menuitem" className={`${styles.projectMenuItem} ${styles.projectMenuItemDanger}`} onClick={(e) => { dialogTriggerRef.current = e.currentTarget.closest('[data-project-menu-wrap="true"]')?.querySelector('button') as HTMLElement | null; setDeleteTarget(project); setMenuProjectId(null); }}><Trash2 size={14} aria-hidden="true" /> Delete project</button>
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {renameTarget ? (
        <div className={styles.dialogOverlay} role="dialog" aria-modal="true" aria-label="Rename project" onClick={(e) => { if (e.target === e.currentTarget) closeRenameDialog(); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); closeRenameDialog(); } }}>
          <div className={styles.dialogCard}>
            <p className={styles.dialogEyebrow}>Project</p>
            <h2 className={styles.dialogTitle}>Rename project</h2>
            <label className={styles.dialogField}>
              <span className={styles.dialogLabel}>Project name</span>
              <input
                ref={renameInputRef}
                className={styles.dialogInput}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleRenameProject(renameTarget, renameValue); } }}
                maxLength={80}
              />
            </label>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.dialogBtnSecondary} onClick={closeRenameDialog}>Cancel</button>
              <button type="button" className={styles.dialogBtnPrimary} onClick={() => handleRenameProject(renameTarget, renameValue)}>Save</button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className={styles.dialogOverlay} role="dialog" aria-modal="true" aria-label="Delete project" onClick={(e) => { if (e.target === e.currentTarget) closeDeleteDialog(); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); closeDeleteDialog(); } }}>
          <div className={styles.dialogCard}>
            <p className={styles.dialogEyebrow}>Delete</p>
            <h2 className={styles.dialogTitle}>Delete project?</h2>
            <p className={styles.dialogText}>This permanently removes <strong>{deleteTarget.name}</strong> and its saved draft from this browser.</p>
            <div className={styles.dialogActions}>
              <button ref={deleteCancelRef} type="button" className={styles.dialogBtnSecondary} disabled={actionBusy} onClick={closeDeleteDialog}>Cancel</button>
              <button type="button" className={styles.dialogBtnDanger} disabled={actionBusy} onClick={() => { void handleDeleteProject(deleteTarget); }}>{actionBusy ? "Deleting..." : "Delete project"}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
