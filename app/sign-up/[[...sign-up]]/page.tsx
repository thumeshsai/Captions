import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthSignedInRedirect } from "@/components/AuthSignedInRedirect";
import styles from "../../sign-in/auth.module.css";

function safeRedirectUrl(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || typeof raw !== "string") return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string | string[] }>;
}) {
  const { userId } = await auth();
  const params = await searchParams;
  const redirectUrl = safeRedirectUrl(params.redirect_url);
  if (userId) redirect(redirectUrl);

  return (
    <main className={styles.page}>
      <Suspense fallback={null}><AuthSignedInRedirect /></Suspense>
      <div className={styles.shell}>
        <Link href="/" className={styles.brand} aria-label="CaptionStudios home">
          caption<span className={styles.brandAccent}>studios</span>
        </Link>
        <p className={styles.eyebrow}>GET STARTED</p>
        <h1 className={styles.title}>Create your studio</h1>
        <p className={styles.sub}>Make reels with clean captions, your edits, and your exports in one place.</p>

        <div className={styles.clerkWrap}>
          <SignUp
            routing="path"
            path="/sign-up"
            signInUrl={redirectUrl !== "/dashboard" ? `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}` : "/sign-in"}
            fallbackRedirectUrl={redirectUrl}
            signInFallbackRedirectUrl={redirectUrl}
            appearance={{
              variables: {
                colorPrimary: "#ffd166",
                colorBackground: "#151412",
                colorText: "#fff4ec",
                colorTextSecondary: "rgba(255,244,236,0.72)",
                colorDanger: "#ff8a7a",
                borderRadius: "12px",
                fontFamily: 'var(--font-manrope), "Manrope", sans-serif',
              } as Record<string, string>,
              elements: {
                rootBox: { width: "100%" },
                cardBox: { width: "100%", boxShadow: "none" },
                card: {
                  width: "100%",
                  background: "#151412",
                  border: "1px solid rgba(255,253,212,0.14)",
                  boxShadow: "0 20px 48px rgba(0,0,0,0.28)",
                },
                headerTitle: { color: "#fff4ec", fontFamily: 'var(--font-cormorant), "Cormorant Garamond", Georgia, serif' },
                headerSubtitle: { color: "rgba(255,244,236,0.72)" },
                socialButtonsBlockButton: {
                  background: "#1a1815",
                  border: "1px solid rgba(255,253,212,0.16)",
                  color: "#fff4ec",
                },
                socialButtonsBlockButtonText: { color: "#fff4ec", fontWeight: "600" },
                formFieldLabel: { color: "rgba(255,244,236,0.82)" },
                formFieldInput: {
                  background: "#0c0b0a",
                  border: "1px solid rgba(255,253,212,0.18)",
                  color: "#fff4ec",
                },
                formButtonPrimary: {
                  background: "#ffd166",
                  color: "#0c0b0a",
                  fontWeight: "700",
                  textTransform: "none",
                },
                footerActionLink: { color: "#ffd166" },
                identityPreviewText: { color: "#fff4ec" },
                identityPreviewEditButton: { color: "#ffd166" },
                formFieldInputShowPasswordButton: { color: "rgba(255,244,236,0.72)" },
                dividerLine: { background: "rgba(255,253,212,0.14)" },
                dividerText: { color: "rgba(255,244,236,0.55)" },
                footer: { background: "transparent" },
              },
            }}
          />
        </div>

        <p className={styles.footer}>
          Already have an account? <Link href={redirectUrl !== "/dashboard" ? `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}` : "/sign-in"}>Sign in</Link>
        </p>
      </div>
    </main>
  );
}
