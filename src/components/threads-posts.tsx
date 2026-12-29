"use client";

import { useEffect, useId, useState } from "react";
import { SuggestionRow } from "@/components/suggestion-row";
import { NothingYet, ThreadsMain } from "@/components/threads-parts";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Suggestion } from "@/lib/threads/types";
import { type UpdateSuggestion, useSuggestions } from "@/lib/threads/use-suggestions";

const WEEKDAYS = "日一二三四五六";

/** `12/30 週三 12:00` */
function formatTime(publishAt: string) {
  const date = new Date(publishAt);
  return `${date.getMonth() + 1}/${date.getDate()} 週${WEEKDAYS[date.getDay()]} ${publishAt.slice(11)}`;
}

/** 現在幾點，每半分鐘更新：頁面會一直開著等時間到 */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** 離開欄位才存：打到一半就存的話，這篇會在清單裡跳來跳去 */
function PublishAt({ post, onUpdate }: { post: Suggestion; onUpdate: UpdateSuggestion }) {
  const id = useId();
  const saved = post.publishAt ?? "";
  const [value, setValue] = useState(saved);
  return (
    <div className="flex items-center gap-3">
      <Label htmlFor={id} className="shrink-0">
        什麼時候發
      </Label>
      <Input
        id={id}
        type="datetime-local"
        className="w-auto"
        min="2000-01-01T00:00"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={({ target }) => {
          // 少填一格時 value 也是空的，跟整個清掉要分開，不然排程會不見
          if (!target.validity.valid) {
            target.value = saved;
            setValue(saved);
          } else if (value !== saved) void onUpdate(post.id, { publishAt: value });
        }}
      />
    </div>
  );
}

export function ThreadsPosts() {
  const { suggestions, error, update } = useSuggestions();
  const now = useNow();
  /** 攤開的那篇，記的是攤開當時的樣子 */
  const [opened, setOpened] = useState<Suggestion | null>(null);
  // 還沒排的放最後。攤開的那篇照原本的時間排，改時間時按鈕才不會在手底下跑掉
  const sortKey = (post: Suggestion) =>
    (post.id === opened?.id ? opened : post).publishAt || "9999";
  const posts =
    suggestions
      ?.filter(({ replyTo }) => !replyTo)
      .toSorted((a, b) => sortKey(a).localeCompare(sortKey(b))) ?? [];

  return (
    <ThreadsMain title="貼文排程">
      {posts.length > 0 ? (
        <ul>
          {posts.map((post) => (
            <SuggestionRow
              key={post.id}
              suggestion={post}
              label={
                <span className="flex items-center gap-2 tabular-nums">
                  {post.publishAt ? formatTime(post.publishAt) : "還沒排時間"}
                  {post.publishAt && new Date(post.publishAt) <= now && <Badge>時間到了</Badge>}
                </span>
              }
              summary={post.draft.split("\n", 1)[0]}
              expanded={opened?.id === post.id}
              onToggle={() => setOpened(opened?.id === post.id ? null : post)}
              onUpdate={update}
            >
              <PublishAt post={post} onUpdate={update} />
            </SuggestionRow>
          ))}
        </ul>
      ) : (
        <NothingYet
          loading={suggestions === null}
          error={error}
          title="目前沒有要發的"
          hint="跟 Claude 說「下一篇 Threads 寫什麼」，草稿會排在這裡，時間到了由你自己發。"
        />
      )}
    </ThreadsMain>
  );
}
