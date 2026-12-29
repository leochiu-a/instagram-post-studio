"use client";

import {
  CalendarClockIcon,
  ChartNoAxesColumnIcon,
  ClapperboardIcon,
  LayoutGridIcon,
  ListChecksIcon,
  MenuIcon,
  MessageCircleReplyIcon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    name: "Instagram",
    pages: [
      { href: "/", name: "貼文", Icon: LayoutGridIcon },
      { href: "/reels", name: "Reels", Icon: ClapperboardIcon },
    ],
  },
  {
    name: "Threads",
    pages: [
      { href: "/threads", name: "今天", Icon: ListChecksIcon },
      { href: "/threads/replies", name: "回文", Icon: MessageCircleReplyIcon },
      { href: "/threads/posts", name: "貼文排程", Icon: CalendarClockIcon },
      { href: "/threads/results", name: "成效", Icon: ChartNoAxesColumnIcon },
      { href: "/threads/peers", name: "同行", Icon: UsersIcon },
    ],
  },
] as const;

/** 桌機固定在左側；手機只留最上面一列，按了才往下展開 */
export function StudioSidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const navId = useId();

  return (
    <aside className="flex shrink-0 flex-col border-b md:sticky md:top-0 md:h-dvh md:w-52 md:overflow-y-auto md:border-r md:border-b-0">
      <div className="flex h-14 shrink-0 items-center justify-between px-5">
        <span className="font-semibold tracking-tight">Post Studio</span>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 md:hidden"
          aria-label="選單"
          aria-expanded={open}
          aria-controls={navId}
          onClick={() => setOpen(!open)}
        >
          <MenuIcon />
        </Button>
      </div>
      <nav
        id={navId}
        aria-label="主選單"
        className={cn("flex-col gap-5 px-3 pb-4 md:flex", open ? "flex" : "hidden")}
      >
        {GROUPS.map((group) => (
          <div key={group.name} className="flex flex-col gap-1">
            <p id={`${navId}-${group.name}`} className="text-muted-foreground px-2.5 text-xs">
              {group.name}
            </p>
            <ul aria-labelledby={`${navId}-${group.name}`} className="flex flex-col gap-0.5">
              {group.pages.map(({ href, name, Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={pathname === href ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "hover:bg-muted focus-visible:ring-ring/50 flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition-colors duration-100 outline-none focus-visible:ring-3",
                      pathname === href ? "bg-muted" : "text-muted-foreground",
                    )}
                  >
                    <Icon className="size-4" />
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
