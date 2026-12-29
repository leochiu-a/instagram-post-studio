"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { SuggestionRow } from "@/components/suggestion-row";
import { ExperimentSummary } from "@/components/threads-experiment";
import { NothingYet, Section, ThreadsMain } from "@/components/threads-parts";
import { XQueue } from "@/components/x-queue";
import { formatDayTime } from "@/lib/publication";
import {
  DAILY_GOALS,
  DAILY_TOTAL,
  dayOf,
  doneCount,
  progressOn,
  shiftDay,
  type Task,
  taskOf,
} from "@/lib/threads/growth";
import type { FollowerDay, Suggestion } from "@/lib/threads/types";
import { useGrowth } from "@/lib/threads/use-growth";
import { useSuggestions } from "@/lib/threads/use-suggestions";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const TASKS: { task: Task; title: string; empty: ReactNode }[] = [
  {
    task: "post",
    title: "發一篇",
    empty: (
      <>
        今天沒有排貼文。到{" "}
        <Link href="/threads/posts" className="underline underline-offset-4">
          貼文排程
        </Link>{" "}
        把一篇排到今天，或跟 Claude 說「下一篇 Threads 寫什麼」。
      </>
    ),
  },
  {
    task: "reply",
    title: "回別人的貼文",
    empty: "可以回的不夠了，跟 Claude 說「幫我找可以回的 Threads」。",
  },
  {
    task: "comment",
    title: "回自己的留言",
    empty: "目前沒有留言要回，跟 Claude 說「幫我找可以回的 Threads」再看一次。",
  },
];

/** 洞察頁的檔案點擊只留大約 12 天，一週沒收就該收了 */
const RESULTS_EVERY = 7;

const WEEKDAYS = "日一二三四五六";
const weekday = (day: string) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];

/** 最近 7 天各做了幾件，今天在最右邊 */
function Week({ days }: { days: { day: string; done: number }[] }) {
  return (
    <ol aria-label="最近 7 天" className="grid grid-cols-7 gap-1.5 sm:max-w-md">
      {days.map(({ day, done }, index) => (
        <li
          key={day}
          aria-label={`${day}，${done}／${DAILY_TOTAL}`}
          className={cn(
            "flex flex-col items-center rounded-lg py-1.5 text-sm tabular-nums",
            done === DAILY_TOTAL ? "bg-primary text-primary-foreground" : "bg-muted",
            done === 0 && "text-muted-foreground",
          )}
        >
          <span className="text-xs">{index === days.length - 1 ? "今天" : weekday(day)}</span>
          {done === DAILY_TOTAL ? (
            <CheckIcon className="my-0.5 size-4" />
          ) : (
            `${done}/${DAILY_TOTAL}`
          )}
        </li>
      ))}
    </ol>
  );
}

function Followers({ followers }: { followers: FollowerDay[] }) {
  const last = followers.at(-1);
  if (!last) return null;
  const weekAgo = followers.find(({ date }) => date === shiftDay(last.date, -7));
  const gained = weekAgo && last.followers - weekAgo.followers;
  return (
    <p className="text-sm tabular-nums">
      {last.followers.toLocaleString("en-US")} 位追蹤者
      {gained !== undefined && `，一週 ${gained > 0 ? "+" : ""}${gained}`}
      <span className="text-muted-foreground">（到 {last.date.slice(5).replace("-", "/")}）</span>
    </p>
  );
}

export function ThreadsToday() {
  const { suggestions, done, error, update } = useSuggestions();
  const { growth, error: growthError } = useGrowth();
  const now = useNow();
  const [selected, setSelected] = useState<string | null>(null);

  if (suggestions === null || growth === null) {
    return (
      <ThreadsMain title="今天">
        <NothingYet loading error={error ?? growthError} title="" hint="" />
      </ThreadsMain>
    );
  }

  const today = dayOf(now.toISOString());
  const progress = progressOn(today, done, growth.postedAt);
  const week = Array.from({ length: 7 }, (_, index) => shiftDay(today, index - 6)).map((day) => ({
    day,
    done: doneCount(progressOn(day, done, growth.postedAt)),
  }));
  /** 今天輪得到的：貼文只看排到今天或之前的，早該發的在前 */
  const queue = (task: Task): Suggestion[] => {
    const open = suggestions.filter((each) => taskOf(each) === task);
    if (task !== "post") return open;
    return open
      .filter(({ publishAt }) => publishAt && publishAt.slice(0, 10) <= today)
      .toSorted((a, b) => (a.publishAt ?? "").localeCompare(b.publishAt ?? ""));
  };
  const lastDay = growth.followers.at(-1)?.date;
  const [current] = growth.experiments;

  return (
    <ThreadsMain title="今天">
      <div className="-mt-6 flex flex-col gap-3">
        <Week days={week} />
        <Followers followers={growth.followers} />
      </div>

      <XQueue done={done} onUpdate={update} />

      {TASKS.map(({ task, title, empty }) => {
        const goal = DAILY_GOALS[task];
        const left = Math.max(goal - progress[task], 0);
        const rows = queue(task).slice(0, left);
        return (
          <Section
            key={task}
            title={
              <span className="flex items-center gap-2">
                {title}
                <span className="text-muted-foreground font-normal tabular-nums">
                  {progress[task]}／{goal}
                </span>
                {left === 0 && <CheckIcon aria-label="做完了" className="size-4" />}
              </span>
            }
          >
            {rows.length > 0 && (
              <ul>
                {rows.map((each) => (
                  <SuggestionRow
                    key={each.id}
                    suggestion={each}
                    label={
                      each.replyTo
                        ? new URL(each.replyTo.url).pathname.split("/")[1]
                        : formatDayTime(each.publishAt ?? "")
                    }
                    summary={each.replyTo?.text ?? each.draft.split("\n", 1)[0]}
                    expanded={selected === each.id}
                    onToggle={() => setSelected(selected === each.id ? null : each.id)}
                    onUpdate={update}
                  />
                ))}
              </ul>
            )}
            {rows.length < left && <p className="text-muted-foreground text-sm">{empty}</p>}
          </Section>
        );
      })}

      {(!lastDay || lastDay < shiftDay(today, -RESULTS_EVERY)) && (
        <Section title="收這週的成效">
          <p className="text-sm">跟 Claude 說「更新 Threads 成效」。過了約 12 天就補不回來。</p>
        </Section>
      )}

      {current && (
        <Section title="正在試的事">
          <ExperimentSummary experiment={current} followers={growth.followers} />
        </Section>
      )}
    </ThreadsMain>
  );
}
