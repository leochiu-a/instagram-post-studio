"use client";

import { LayersIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListHeader } from "./list-header";
import { SlideCard } from "./slide-card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { SAMPLE } from "@/lib/markdown";
import { useHydrated, usePostList } from "@/lib/post-store";
import {
  formatDay,
  formatDayTime,
  PUBLISH_LABEL,
  publishState,
  toLocalInput,
} from "@/lib/publication";
import { CANVAS } from "@/lib/theme";
import { useFitScale } from "@/lib/use-fit-scale";
import { cn } from "@/lib/utils";
import type { PostFileMeta } from "@/lib/post-file";
import type { Post } from "@/lib/types";

/** 格子裡的封面：直接縮放真正的版型，不另外做一套假的預覽 */
function Cover({ post }: { post: Post }) {
  const cover = post.slides[0];
  // 一格再寬也不需要超過原尺寸的一半
  const { ref, scale } = useFitScale(0.5, 0.22);

  return (
    <div
      ref={ref}
      className="bg-muted w-full overflow-hidden"
      style={{ aspectRatio: `${CANVAS.width} / ${CANVAS.height}` }}
    >
      {cover && (
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <SlideCard
            slide={cover}
            handle={post.handle}
            topic={post.topic}
            theme={post.theme}
            decorative
          />
        </div>
      )}
    </div>
  );
}

/** 給報讀器的狀態。封面上只看得到日期，這裡連時間一起講 */
function stateLabel(meta: PostFileMeta) {
  const state = publishState(meta);
  return state === "draft" && meta.scheduled
    ? `預計 ${formatDayTime(meta.scheduled)} 發布`
    : PUBLISH_LABEL[state];
}

/** 封面右上角的發布標示：發了沒、預計哪天發。每篇都該有日期，沒排的也標出來 */
function PublishBadge({ meta }: { meta: PostFileMeta }) {
  const state = publishState(meta);
  const draftLabel = meta.scheduled ? formatDay(meta.scheduled) : "未排";
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-[0.65rem] font-medium text-white",
        { published: "bg-emerald-700", pending: "bg-amber-700", draft: "bg-blue-700" }[state],
        state === "draft" && !meta.scheduled && "bg-red-700",
      )}
    >
      {state === "draft" ? draftLabel : PUBLISH_LABEL[state]}
    </span>
  );
}

export function PostList() {
  const { entries, addPost, removePost } = usePostList();
  const hydrated = useHydrated();
  /**
   * 等待確認的那一篇。刪除會把 .md 跟它整個圖片資料夾一起收掉，沒有還原，
   * 而按鈕就浮在封面上、跟「開啟」只差幾個像素 —— 這種手滑要攔下來。
   *
   * 對話框只有一個、放在清單外面：每張卡片各掛一個等於在 DOM 裡養 N 個
   * 永遠關著的對話框。
   */
  const [pending, setPending] = useState<Post | null>(null);
  const router = useRouter();
  // 檔名由 server 決定，所以要等它回來才知道要跳去哪一篇
  const open = (id: Promise<string>) => void id.then((slug) => router.push(`/post/${slug}`));

  return (
    <div className="flex min-h-full flex-col">
      <ListHeader title="貼文" spec="1080×1350 · PNG / ZIP">
        <Button size="sm" onClick={() => open(addPost())}>
          <PlusIcon data-icon="inline-start" />
          新增貼文
        </Button>
      </ListHeader>

      {!hydrated ? (
        /* 貼文在 content/posts，第一次讀完之前不能顯示「還沒有貼文」—— 那是誤報 */
        <Empty className="flex-1 py-24">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Spinner />
            </EmptyMedia>
            <EmptyTitle>讀取貼文…</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : entries.length === 0 ? (
        <Empty className="flex-1 py-24">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LayersIcon />
            </EmptyMedia>
            <EmptyTitle>還沒有貼文</EmptyTitle>
            <EmptyDescription>按右上角的「新增貼文」開一份新的版型。</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => open(addPost("Vite+ 前端工具鏈全解析", SAMPLE))}
            >
              載入範例貼文
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        /*
          feed 格線，不是檔案列表。

          一組貼文要判斷的是「這些東西擺在一起好不好看」，所以作品要貼著彼此鋪滿，
          中間只留 2px —— 卡片外框、內距、底下兩行說明文字全部拿掉之後，
          畫面上剩下的就只有作品本身。Later 的 Visual Planner 就是這個形態。

          標題也不另外印一遍：封面本來就把大標寫在上面了，
          真正需要細節時 hover 才浮出來。
        */
        <ul className="grid grid-cols-3 gap-0.5 p-0.5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8">
          {entries.map(({ post, meta }) => (
            <li key={post.id} className="group relative">
              <Link
                href={`/post/${post.id}`}
                aria-label={`開啟「${post.title}」（${stateLabel(meta)}）`}
                className="focus-visible:ring-ring/50 rounded-xs relative block overflow-hidden outline-none focus-visible:z-10 focus-visible:ring-3"
              >
                <Cover post={post} />

                {/* IG 用一個疊圖示標示多圖貼文，這裡直接把頁數寫出來 */}
                <div className="pointer-events-none absolute top-1.5 right-1.5 left-9 flex flex-wrap justify-end gap-1">
                  <PublishBadge meta={meta} />
                  <span className="rounded bg-black/55 px-1.5 py-0.5 font-mono text-[0.65rem] text-white tabular-nums backdrop-blur-sm">
                    {String(post.slides.length).padStart(2, "0")}
                  </span>
                </div>

                {/*
                  資訊層。桌機 hover 才浮出；觸控沒有 hover，就一直留著。
                  漸層不是裝飾，是讓白字壓在任何封面上都讀得到的遮罩。
                */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-black/80 to-transparent px-2 pt-8 pb-2 transition-opacity duration-150 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                  <p className="truncate text-xs font-medium text-white">{post.title}</p>
                  <p className="truncate font-mono text-[0.65rem] tracking-wide text-white/70 tabular-nums">
                    {post.theme.toUpperCase()} · {post.handle}
                  </p>
                  {publishState(meta) === "draft" && meta.scheduled && (
                    <p className="truncate font-mono text-[0.65rem] tracking-wide text-white/70 tabular-nums">
                      預計 {toLocalInput(meta.scheduled).replace("T", " ")}
                    </p>
                  )}
                  {meta.published && (
                    <p className="truncate font-mono text-[0.65rem] tracking-wide text-white/70 tabular-nums">
                      發布 {toLocalInput(meta.published).replace("T", " ")}
                    </p>
                  )}
                </div>
              </Link>

              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={`刪除「${post.title}」`}
                className="bg-background/85 text-muted-foreground hover:text-destructive absolute top-1.5 left-1.5 size-7 shadow-sm backdrop-blur-sm transition-opacity duration-150 focus-visible:opacity-100 md:size-6 md:opacity-0 md:group-hover:opacity-100"
                onClick={() => setPending(post)}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog
        open={pending !== null}
        onOpenChange={(next) => {
          if (!next) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>刪除「{pending?.title}」？</AlertDialogTitle>
            <AlertDialogDescription>
              這篇的 {pending?.slides.length} 張頁面與它用到的圖片都會從磁碟上刪掉，沒辦法還原。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (pending) removePost(pending.id);
                setPending(null);
              }}
            >
              刪除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
