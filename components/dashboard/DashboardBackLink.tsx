import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import styles from "./Dashboard.module.css";

type DashboardBackLinkProps = {
  href?: string;
  label?: string;
};

export function DashboardBackLink({
  href = "/dashboard",
  label = "Back to Dashboard",
}: DashboardBackLinkProps) {
  return (
    <Link href={href} className={styles.backToDashboard} aria-label={label}>
      <ArrowLeft size={16} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}
