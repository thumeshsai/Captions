import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";

export const metadata: Metadata = {
  title: "CaptionStudio - Word-timed captions for Indian-language reels",
  description:
    "Create, edit, and export word-timed captions in Telugu, Tenglish, and English. Preview real samples, then sign in to upload your own reels.",
  alternates: { canonical: "/" },
};

export default function RootPage() {
  return <LandingPage />;
}
