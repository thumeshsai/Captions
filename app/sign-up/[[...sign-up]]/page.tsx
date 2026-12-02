"use client";

import { SignUp } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import gsap from "gsap";
import { useEffect, useRef } from "react";

export default function Page() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from("[data-anim='brand']", { y: 24, opacity: 0, duration: 0.7 })
        .from("[data-anim='sub']", { y: 16, opacity: 0, duration: 0.5 }, "-=0.45")
        .from("[data-anim='card']", { y: 28, opacity: 0, scale: 0.98, duration: 0.7 }, "-=0.35")
        .from("[data-anim='glow']", { opacity: 0, scale: 0.8, duration: 1.2 }, 0);
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <main
      ref={root}
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "32px 16px",
        background: "#000",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        data-anim="glow"
        style={{
          position: "absolute",
          inset: "auto auto 10% -10%",
          width: 500,
          height: 500,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(41,151,255,0.18), transparent 68%)",
          pointerEvents: "none",
        }}
      />
      <div
        data-anim="glow"
        style={{
          position: "absolute",
          top: "-10%",
          right: "-5%",
          width: 420,
          height: 420,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(90,200,250,0.12), transparent 68%)",
          pointerEvents: "none",
        }}
      />
      <div style={{ width: "100%", maxWidth: 440, position: "relative", zIndex: 1 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            data-anim="brand"
            style={{ fontFamily: "var(--font-heading)", fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em", color: "#f5f5f7" }}
          >
            Caption<span style={{ color: "#2997ff" }}>Studios</span>
          </div>
          <p data-anim="sub" style={{ marginTop: 8, color: "#86868b", fontSize: 14 }}>
            Create your account to get started
          </p>
        </div>
        <div data-anim="card">
          <SignUp
            appearance={{
              baseTheme: dark,
              variables: {
                colorPrimary: "#2997ff",
                colorBackground: "#1c1c1e",
                borderRadius: "12px",
              },
              elements: {
                rootBox: { width: "100%" },
                card: { width: "100%", boxShadow: "0 8px 40px rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.08)" },
              },
            } as any}
          />
        </div>
      </div>
    </main>
  );
}
