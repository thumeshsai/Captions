"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";

function safeRedirectUrl(value: string | null): string {
  if (!value || typeof value !== "string") return "/dashboard";
  if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export function AuthSignedInRedirect() {
  const { isLoaded, userId } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!isLoaded || !userId) return;
    const target = safeRedirectUrl(searchParams.get("redirect_url"));
    router.replace(target);
  }, [isLoaded, userId, router, searchParams]);

  return null;
}
