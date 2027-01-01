import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/next";
import {
  Bitter,
  Bricolage_Grotesque,
  Cormorant_Garamond,
  Inter,
  JetBrains_Mono,
  Manrope,
  NTR,
} from "next/font/google";
import "./globals.css";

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

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-cormorant",
  display: "swap",
});

const bitter = Bitter({
  subsets: ["latin"],
  weight: ["800"],
  variable: "--font-bitter",
  display: "swap",
});

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["800"],
  variable: "--font-bricolage",
  display: "swap",
});

const ntr = NTR({
  subsets: ["telugu"],
  weight: ["400"],
  variable: "--font-ntr",
  display: "swap",
});

const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "CaptionStudio - Word-timed subtitles for Indian-language reels",
    template: "%s | CaptionStudio",
  },
  description:
    "Turn short videos and audio into editable, word-timed subtitles in Telugu, Hindi, Tamil, Kannada, Malayalam or English. Export SRT, VTT, and ASS.",
  applicationName: "CaptionStudio",
  keywords: [
    "subtitles",
    "captions",
    "Telugu subtitles",
    "Hindi subtitles",
    "Tamil subtitles",
    "Kannada subtitles",
    "Malayalam subtitles",
    "Indian language captions",
    "SRT export",
    "VTT export",
    "word-timed captions",
    "reels subtitles",
  ],
  authors: [{ name: "CaptionStudio" }],
  creator: "CaptionStudio",
  publisher: "CaptionStudio",
  category: "video",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "CaptionStudio",
    title: "CaptionStudio - Word-timed subtitles for Indian-language reels",
    description:
      "Turn short videos and audio into editable, word-timed subtitles in Telugu, Hindi, Tamil, Kannada, Malayalam or English. Export SRT, VTT, and ASS.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "CaptionStudio - Word-timed subtitles for Indian-language reels",
    description:
      "Turn short videos and audio into editable, word-timed subtitles in Telugu, Hindi, Tamil, Kannada, Malayalam or English. Export SRT, VTT, and ASS.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0b0a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      afterSignOutUrl="/"
    >
      <html
        lang="en"
        className={[
          inter.variable,
          jetbrainsMono.variable,
          manrope.variable,
          cormorantGaramond.variable,
          bitter.variable,
          bricolageGrotesque.variable,
          ntr.variable,
        ].join(" ")}
      >
        <body suppressHydrationWarning>
          {children}
          <Analytics />
        </body>
      </html>
    </ClerkProvider>
  );
}
