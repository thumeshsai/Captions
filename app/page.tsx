import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/landing/LandingPage";

export const metadata: Metadata = {
  title: "CaptionStudio - Word-timed captions for Indian-language reels",
  description:
    "Create, edit, and export word-timed captions in Telugu, Tenglish, and English. Preview real samples, then sign in to upload your own reels.",
  alternates: { canonical: "/" },
};

export default async function RootPage() {
  const { userId } = await auth();
  if (userId) redirect("/dashboard");

  return <LandingPage />;
}
