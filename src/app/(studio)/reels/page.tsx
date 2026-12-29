import type { Metadata } from "next";
import { ReelList } from "@/components/reel-list";

export const metadata: Metadata = { title: "Reels · Post Studio" };

export default function ReelsPage() {
  return <ReelList />;
}
