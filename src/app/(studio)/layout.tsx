import { StudioSidebar } from "@/components/studio-sidebar";

/** 各個清單頁共用左側選單。編輯貼文、播放 reel 要整個畫面，所以不在這一組裡 */
export default function StudioLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <StudioSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
