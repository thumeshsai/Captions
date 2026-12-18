"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import styles from "./AuthPromptModal.module.css";

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  redirectUrl?: string;
};

export function AuthPromptModal({
  open,
  onClose,
  title = "Sign in to continue",
  message = "Create a free account to upload videos, generate captions, edit in the studio, and export your reels.",
  redirectUrl = "/dashboard",
}: Props) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`;
  const signUpHref = `/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`;

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={styles.card}>
        <button ref={closeRef} type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
        <p className={styles.eyebrow}>CAPTION STUDIOS</p>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.message}>{message}</p>
        <div className={styles.actions}>
          <Link href={signUpHref} className={styles.primary}>Create account</Link>
          <Link href={signInHref} className={styles.secondary}>Sign in</Link>
        </div>
        <p className={styles.note}>Free to start. Your work stays in your account.</p>
      </div>
    </div>
  );
}
