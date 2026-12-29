import type { Metadata } from "next";
import { ThreadsPosts } from "@/components/threads-posts";

export const metadata: Metadata = { title: "Threads 貼文排程 · Post Studio" };

export default function ThreadsPostsPage() {
  return <ThreadsPosts />;
}
