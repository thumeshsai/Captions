import type { Metadata } from "next";
import {
  Alfa_Slab_One,
  Anek_Telugu,
  Bebas_Neue,
  Hind_Guntur,
  Mandali,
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

const plusJakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: "variable", variable: "--font-plus-jakarta", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], weight: "variable", variable: "--font-montserrat", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins", display: "swap" });
const bebasNeue = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--font-bebas", display: "swap" });
const notoTelugu = Noto_Sans_Telugu({ subsets: ["telugu", "latin"], weight: "variable", variable: "--font-noto-telugu", display: "swap" });
const notoSerifTelugu = Noto_Serif_Telugu({ subsets: ["telugu", "latin"], weight: "variable", variable: "--font-noto-serif-telugu", display: "swap" });
const notoDevanagari = Noto_Sans_Devanagari({ subsets: ["devanagari", "latin"], weight: "variable", variable: "--font-noto-devanagari", display: "swap" });
const notoTamil = Noto_Sans_Tamil({ subsets: ["tamil", "latin"], weight: "variable", variable: "--font-noto-tamil", display: "swap" });
const notoKannada = Noto_Sans_Kannada({ subsets: ["kannada", "latin"], weight: "variable", variable: "--font-noto-kannada", display: "swap" });
const notoMalayalam = Noto_Sans_Malayalam({ subsets: ["malayalam", "latin"], weight: "variable", variable: "--font-noto-malayalam", display: "swap" });
const anekTelugu = Anek_Telugu({ subsets: ["telugu", "latin"], weight: "variable", variable: "--font-anek-telugu", display: "swap" });
const ramabhadra = Ramabhadra({ subsets: ["telugu", "latin"], weight: "400", variable: "--font-ramabhadra", display: "swap" });
const mandali = Mandali({ subsets: ["telugu", "latin"], weight: "400", variable: "--font-mandali", display: "swap" });
const hindGuntur = Hind_Guntur({ subsets: ["telugu", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-hind-guntur", display: "swap" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], weight: ["600"], variable: "--font-space-grotesk", display: "swap" });
const robotoSlab = Roboto_Slab({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-roboto-slab", display: "swap" });
const zillaSlab = Zilla_Slab({ subsets: ["latin"], weight: ["700"], variable: "--font-zilla-slab", display: "swap" });
const alfaSlabOne = Alfa_Slab_One({ subsets: ["latin"], weight: "400", variable: "--font-alfa-slab", display: "swap" });

const editorFontVars = [
  plusJakarta.variable,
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
  robotoSlab.variable,
  zillaSlab.variable,
  alfaSlabOne.variable,
].join(" ");

export const metadata: Metadata = {
  title: "Editor",
  robots: { index: false, follow: false },
};

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return <div className={editorFontVars} style={{ display: "contents" }}>{children}</div>;
}
