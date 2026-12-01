import type { Metadata, Viewport } from "next";
import {
  Inter,
  JetBrains_Mono,
  Noto_Sans_Devanagari,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-plus-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-jetbrains",
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu", "latin"],
  weight: "variable",
  variable: "--font-noto-telugu",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  weight: "variable",
  variable: "--font-noto-devanagari",
  display: "swap",
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil", "latin"],
  weight: "variable",
  variable: "--font-noto-tamil",
  display: "swap",
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada", "latin"],
  weight: "variable",
  variable: "--font-noto-kannada",
  display: "swap",
});

const notoMalayalam = Noto_Sans_Malayalam({
  subsets: ["malayalam", "latin"],
  weight: "variable",
  variable: "--font-noto-malayalam",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SubtitleStudio — Fast subtitles for Indian-language reels",
  description:
    "Turn short videos and audio into editable, word-timed subtitles in Telugu, Hindi, Tamil, Kannada, Malayalam or English. Export SRT and VTT.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={[
        plusJakarta.variable,
        inter.variable,
        jetbrainsMono.variable,
        notoTelugu.variable,
        notoDevanagari.variable,
        notoTamil.variable,
        notoKannada.variable,
        notoMalayalam.variable,
      ].join(" ")}
    >
      <body>{children}</body>
    </html>
  );
}
