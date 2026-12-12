"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Film, MoreHorizontal, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { deleteProject, readProjects, setProjectHiddenFromRecent, touchProject, upsertProject, writeActiveProject } from "@/lib/projects/storage";
import { deleteProjectMedia } from "@/lib/media/storage";
import type { ProjectRecord } from "@/lib/projects/types";
import styles from "./Dashboard.module.css";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Recently";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

type StatusFilter = "all" | "draft" | "exported" | "sample";

export function ProjectsPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [menuProjectId, setMenuProjectId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const reloadProjects = useCallback(() => {
    const next = readProjects().sort((a, b) => (b.lastEditedAt || b.lastOpenedAt || b.updatedAt).localeCompare(a.lastEditedAt || a.lastOpenedAt || a.updatedAt));
    setProjects(next);
    setMounted(true);
  }, []);

  useEffect(() => {
    queueMicrotask(() => reloadProjects());
    const onFocus = () => reloadProjects();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reloadProjects]);

  useEffect(() => {
    if (!menuProjectId) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-project-menu-wrap="true"]')) setMenuProjectId(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuProjectId]);

  // projects are loaded on mount/focus via reloadProjects().

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter === "draft" && !(p.status === "draft" || p.status === "in_progress")) return false;
      if (statusFilter === "exported" && p.status !== "exported") return false;
      if (statusFilter === "sample" && p.projectType !== "sample") return false;
      if (q && !`${p.name} ${p.fileName ?? ""} ${p.selectedOutputStyle ?? ""} ${p.selectedTemplate ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, query, statusFilter]);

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

      <section className={styles.section} aria-label="Project library">
        <div className={styles.filtersRow}>
          <input
            className={styles.searchInput}
            type="search"
            placeholder="Search projects..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search projects"
          />
          <div className={styles.filterChips}>
            {(["all", "draft", "exported", "sample"] as const).map((f) => (
              <button key={f} type="button" className={`${styles.filterChip} ${statusFilter === f ? styles.filterChipActive : ""}`} onClick={() => setStatusFilter(f)}>
                {f === "all" ? "All" : f === "draft" ? "Drafts" : f === "exported" ? "Exported" : "Samples"}
              </button>
            ))}
          </div>
        </div>

        {deleteError ? <div className={styles.emptyState} role="alert"><p className={styles.emptyTitle}>Action failed</p><p>{deleteError}</p></div> : null}

        {!mounted ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>Loading projects...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>{projects.length === 0 ? "No projects yet" : "No matching projects"}</p>
            <p>{projects.length === 0 ? "Upload a video from the Dashboard to create your first project." : "Try a different search or filter."}</p>
          </div>
        ) : (
          <div className={styles.projectGrid}>
            {filtered.map((project) => {
              const statusLabel =
                project.projectType === "sample" ? "Sample" :
                project.status === "exported" && project.hasUnexportedChanges ? "Changes not exported" :
                project.status === "exported" ? "Exported" :
                project.status === "in_progress" ? "In progress" : "Draft";
              const actionLabel = project.status === "exported" && !project.hasUnexportedChanges ? "Open Project" : "Resume Editing";
              const menuOpen = menuProjectId === project.projectId;
              return (
                <article key={project.projectId} className={styles.projectCard}>
                  <button type="button" className={styles.projectThumb} onClick={() => openProject(project)} aria-label={`Open ${project.name}`}>
                    {project.thumbnailDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={project.thumbnailDataUrl} alt="" className={styles.projectThumbImg} />
                    ) : (
                      <span className={styles.projectThumbFallback}><Film size={28} /><span className={styles.projectThumbFallbackText}>No thumbnail</span></span>
                    )}
                    <span className={styles.projectPlayOverlay} aria-hidden="true"><Play size={20} fill="currentColor" /></span>
                    {typeof project.durationSec === "number" ? <span className={styles.projectDuration}>{formatDuration(project.durationSec)}</span> : null}
                  </button>

                  <div className={styles.projectCardTop}>
                    <span className={`${styles.projectStatus} ${project.status === "exported" && !project.hasUnexportedChanges ? styles.projectStatusExported : styles.projectStatusDraft}`}>{statusLabel}</span>
                    <div className={styles.projectMenuWrap} data-project-menu-wrap="true">
                      <button type="button" className={styles.projectMenuBtn} aria-label={`Project actions for ${project.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuProjectId((id) => (id === project.projectId ? null : project.projectId))}>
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
                  </div>

                  <div className={styles.projectInfo}>
                    <p className={styles.projectName} title={project.name}>{project.name}</p>
                    <p className={styles.projectEdited}>Last edited {formatDate(project.lastEditedAt || project.lastOpenedAt || project.updatedAt)}</p>
                    <div className={styles.projectMeta}>
                      {project.selectedOutputStyle ? <span className={styles.metaChip}>{project.selectedOutputStyle}</span> : <span className={styles.metaChip}>No style yet</span>}
                      {project.selectedTemplate ? <span className={styles.metaChip}>{project.selectedTemplate}</span> : <span className={styles.metaChip}>Default template</span>}
                    </div>
                  </div>

                  <button type="button" className={styles.projectOpen} onClick={() => openProject(project)}>{actionLabel}</button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
