import { ImageResponse } from "next/og";

export const alt = "Captions - Word-timed subtitles for Indian-language reels";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "72px",
          background: "linear-gradient(135deg, #000000 0%, #111111 45%, #0a0a0a 100%)",
          color: "#f5f5f7",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -120,
            right: -80,
            width: 360,
            height: 360,
            borderRadius: 9999,
            background: "rgba(41,151,255,0.18)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -140,
            left: -60,
            width: 320,
            height: 320,
            borderRadius: 9999,
            background: "rgba(90,200,250,0.12)",
          }}
        />
        <div style={{ display: "flex", fontSize: 28, color: "#2997ff", marginBottom: 24, letterSpacing: 2 }}>
          CAPTIONSTUDIOS
        </div>
        <div style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, maxWidth: 920 }}>
          Word-timed subtitles for Indian-language reels
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#a1a1a6", marginTop: 28, maxWidth: 900, lineHeight: 1.35 }}>
          Telugu, Hindi, Tamil, Kannada, Malayalam, English. Export SRT, VTT, ASS.
        </div>
      </div>
    ),
    size,
  );
}
