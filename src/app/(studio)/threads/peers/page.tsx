import type { Metadata } from "next";
import { ThreadsPeers } from "@/components/threads-peers";

export const metadata: Metadata = { title: "Threads 同行 · Post Studio" };

export default function ThreadsPeersPage() {
  return <ThreadsPeers />;
}
