import type { Metadata } from "next";
import { ThreadsReplies } from "@/components/threads-replies";

export const metadata: Metadata = { title: "Threads 回文 · Post Studio" };

export default function ThreadsRepliesPage() {
  return <ThreadsReplies />;
}
