import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CaptionStudio - Word-timed subtitles for Indian-language reels",
    short_name: "CaptionStudio",
    description:
      "Turn short videos and audio into editable, word-timed subtitles in Telugu, Hindi, Tamil, Kannada, Malayalam or English.",
    start_url: "/",
    display: "standalone",
    background_color: "#0C0B0A",
    theme_color: "#0C0B0A",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
