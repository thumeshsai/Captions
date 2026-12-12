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
    for (const project of projects) {
      if (project.thumbnailDataUrl || project.mediaKind !== "video") continue;
      if (thumbGenRef.current.has(project.projectId)) continue;
      thumbGenRef.current.add(project.projectId);
      void (async () => {
        try {
          const media = await loadMediaSelection(project.projectId);
          if (!media?.blob) return;
          const url = URL.createObjectURL(media.blob);
          try {
            const dataUrl = await captureVideoFrame(url, 1);
            upsertProject({ ...project, thumbnailDataUrl: dataUrl, updatedAt: new Date().toISOString() });
            reloadProjects();
          } finally {
            URL.revokeObjectURL(url);
          }
        } catch {
          // ignore - show placeholder
        }
      })();
    }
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
    const ok = window.confirm(`Delete "${record.name}"? This permanently removes the saved draft from this browser.`);
    if (!ok) return;
    try {
      deleteProject(record.projectId);
      if (record.projectType === "upload") await deleteProjectMedia(record.projectId);
      setDeleteError(null);
      setMenuProjectId(null);
      reloadProjects();
    } catch {
      setDeleteError("Could not delete this project. Please try again.");
    }
  };

  const handleRenameProject = (record: ProjectRecord) => {
    const nextName = window.prompt("Rename project", record.name)?.trim();
    if (!nextName || nextName === record.name) return;
    upsertProject({ ...record, name: nextName, updatedAt: new Date().toISOString(), lastEditedAt: record.lastEditedAt ?? record.updatedAt });
    setMenuProjectId(null);
    reloadProjects();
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
          <div className={styles.emptyState}><p className={styles.emptyTitle}>Loading projects...</p></div>
        ) : projects.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>No projects yet</p>
            <p>Upload a video from the Dashboard to create your first project.</p>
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
                          <button type="button" role="menuitem" className={styles.projectMenuItem} onClick={() => handleRenameProject(project)}><Pencil size={14} aria-hidden="true" /> Rename</button>
                          <button type="button" role="menuitem" className={styles.projectMenuItem} onClick={() => { setProjectHiddenFromRecent(project.projectId, !project.hiddenFromRecent); setMenuProjectId(null); reloadProjects(); }}>
                            <X size={14} aria-hidden="true" /> {project.hiddenFromRecent ? "Restore to Recent" : "Remove from Recent"}
                          </button>
                          <button type="button" role="menuitem" className={`${styles.projectMenuItem} ${styles.projectMenuItemDanger}`} onClick={() => { void handleDeleteProject(project); }}><Trash2 size={14} aria-hidden="true" /> Delete project</button>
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
    </>
  );
}
