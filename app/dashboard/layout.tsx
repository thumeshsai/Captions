import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Montserrat } from "next/font/google";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Preview sample reels, try captions, and manage your Caption Studio projects.",
  alternates: { canonical: "/dashboard" },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={montserrat.variable} style={{ display: "contents" }}>
      <DashboardShell>{children}</DashboardShell>
    </div>
  );
}
