"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { readProjects, setProjectStorageScope } from "@/lib/projects/storage";
import { migrateLocalProjectsToServerIfNeeded } from "@/lib/projects/serverSync";

export function ProjectStorageScope({
  children,
  allowAnonymous = false,
}: {
  children: React.ReactNode;
  allowAnonymous?: boolean;
}) {
  const { userId, isLoaded } = useAuth();
  // Set synchronously so client reads during this render/useEffect cycle see the right scope.
  setProjectStorageScope(userId ?? null);

  useEffect(() => {
    if (!isLoaded || !userId) return;
    void migrateLocalProjectsToServerIfNeeded(userId, readProjects());
  }, [isLoaded, userId]);

  if (!isLoaded) return null;
  if (!userId && !allowAnonymous) return null;
  return <>{children}</>;
}
