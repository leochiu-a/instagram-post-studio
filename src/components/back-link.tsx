import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * 頂列最左邊的返回。
 *
 * 用原生的 a 而不是 Button render={<Link/>}：base-ui 的 Button 會把
 * role 蓋成 button，導覽用的東西就不再被當成連結（新分頁開、朗讀都會走樣）。
 * 樣式自己補到跟 ghost 按鈕一致就好。
 */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-100 outline-none focus-visible:ring-3"
    >
      <ArrowLeftIcon className="size-4" />
      {children}
    </Link>
  );
}
