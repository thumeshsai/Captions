import type { Metadata } from "next";
import { SettingsPage } from "@/components/dashboard/SettingsPage";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default function DashboardSettingsRoute() {
  return <SettingsPage />;
}
