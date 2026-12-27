import { notFound } from "next/navigation";
import VideoCompareClient from "./VideoCompareClient";

export default function VideoComparePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <VideoCompareClient />;
}
