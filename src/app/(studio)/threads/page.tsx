import type { Metadata } from "next";
import { ThreadsToday } from "@/components/threads-today";

export const metadata: Metadata = { title: "Threads 今天 · Post Studio" };

export default function ThreadsTodayPage() {
  return <ThreadsToday />;
}
