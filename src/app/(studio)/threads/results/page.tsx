import type { Metadata } from "next";
import { ThreadsResults } from "@/components/threads-results";

export const metadata: Metadata = { title: "Threads 成效 · Post Studio" };

export default function ThreadsResultsPage() {
  return <ThreadsResults />;
}
