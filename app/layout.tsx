import type { Metadata, Viewport } from "next";
import {
  Anek_Telugu,
  Bebas_Neue,
  Cormorant_Garamond,
  Hind_Guntur,
  Inter,
  JetBrains_Mono,
  Mandali,
  Manrope,
  Montserrat,
  Noto_Sans_Devanagari,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Noto_Serif_Telugu,
  Plus_Jakarta_Sans,
  Poppins,
  Ramabhadra,
  Roboto_Slab,
  Space_Grotesk,
  Zilla_Slab,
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

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-montserrat",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const bebasNeue = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-bebas",
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu", "latin"],
  weight: "variable",
  variable: "--font-noto-telugu",
  display: "swap",
});

const notoSerifTelugu = Noto_Serif_Telugu({
  subsets: ["telugu", "latin"],
  weight: "variable",
  variable: "--font-noto-serif-telugu",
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

const anekTelugu = Anek_Telugu({
  subsets: ["telugu", "latin"],
  weight: "variable",
  variable: "--font-anek-telugu",
  display: "swap",
});

const ramabhadra = Ramabhadra({
  subsets: ["telugu", "latin"],
  weight: "400",
  variable: "--font-ramabhadra",
  display: "swap",
});

const mandali = Mandali({
  subsets: ["telugu", "latin"],
  weight: "400",
  variable: "--font-mandali",
  display: "swap",
});

const hindGuntur = Hind_Guntur({
  subsets: ["telugu", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-guntur",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const robotoSlab = Roboto_Slab({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-roboto-slab",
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

const zillaSlab = Zilla_Slab({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-zilla-slab",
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
    <html
      lang="en"
      className={[
        plusJakarta.variable,
        inter.variable,
        jetbrainsMono.variable,
        montserrat.variable,
        poppins.variable,
        bebasNeue.variable,
        notoTelugu.variable,
        notoSerifTelugu.variable,
        notoDevanagari.variable,
        notoTamil.variable,
        notoKannada.variable,
        notoMalayalam.variable,
        anekTelugu.variable,
        ramabhadra.variable,
        mandali.variable,
        hindGuntur.variable,
        spaceGrotesk.variable,
        manrope.variable,
        cormorantGaramond.variable,
        robotoSlab.variable,
        zillaSlab.variable,
      ].join(" ")}
    >
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
