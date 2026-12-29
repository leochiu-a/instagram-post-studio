"use client";

import type { ReactNode } from "react";
import { ExperimentSummary } from "@/components/threads-experiment";
import { NothingYet, Section, ThreadsMain } from "@/components/threads-parts";
import {
  awaitingFollowUp,
  byCategory,
  FOLLOW_UP_VIEWS,
  funnel,
  type Rate,
} from "@/lib/threads/review";
import { type ThreadsPost, threadsUrl } from "@/lib/threads/types";
import { useGrowth } from "@/lib/threads/use-growth";
import { useThreadsData } from "@/lib/threads/use-threads-data";
import { cn } from "@/lib/utils";

const NO_DATA = "無資料";
const count = (value: number) => value.toLocaleString("en-US");
const percent = (rate: Rate | null, digits: number) =>
  rate === null ? NO_DATA : `${(rate.value * 100).toFixed(digits)}%`;
/** 看過的人裡只有千分之幾會點進檔案，要兩位小數才看得出變化 */
const PROFILE_DIGITS = 2;
const FOLLOW_DIGITS = 1;
const percentWithCount = (rate: Rate | null, digits: number) =>
  rate === null ? NO_DATA : `${percent(rate, digits)}（${count(rate.count)}）`;

/** 月/日，本機時間 */
function shortDate(iso: string) {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-3xl font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-muted-foreground text-xs">{hint}</dd>
    </div>
  );
}

/** 第一欄是文字，其餘是數字靠右 */
function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-muted-foreground border-b text-xs">
            {columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={cn(
                  "py-2 pl-4 font-medium whitespace-nowrap first:pl-0",
                  index === 0 ? "text-left" : "text-right",
                )}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function NumberCell({ value }: { value: string }) {
  return (
    <td
      className={cn(
        "py-2.5 pl-4 text-right whitespace-nowrap",
        value === NO_DATA && "text-muted-foreground",
      )}
    >
      {value}
    </td>
  );
}

/** 日期與內文第一行，點了開 Threads 上的原文 */
function PostSummary({ post }: { post: ThreadsPost }) {
  return (
    <div className="flex min-w-0 items-baseline gap-3 text-sm">
      <span className="text-muted-foreground w-10 shrink-0 tabular-nums">
        {shortDate(post.postedAt)}
      </span>
      <a
        href={threadsUrl(post.id)}
        target="_blank"
        rel="noreferrer"
        className="focus-visible:ring-ring/50 truncate rounded-sm outline-none hover:underline focus-visible:ring-3"
      >
        {post.text}
      </a>
    </div>
  );
}

function Review({ posts }: { posts: ThreadsPost[] }) {
  const total = funnel(posts);
  const awaiting = awaitingFollowUp(posts);
  return (
    <>
      <Section title="總覽">
        <dl className="grid gap-6 sm:grid-cols-3">
          <Stat label="總瀏覽" value={count(total.views)} hint={`${total.posts} 篇貼文`} />
          <Stat
            label="檔案點擊率"
            value={percent(total.profile, PROFILE_DIGITS)}
            hint="看過貼文後點進個人檔案"
          />
          <Stat
            label="追蹤轉換率"
            value={percent(total.follow, FOLLOW_DIGITS)}
            hint="點進檔案後按下追蹤"
          />
        </dl>
      </Section>

      <Section
        title="接著寫"
        hint={`瀏覽滿 ${count(FOLLOW_UP_VIEWS)}、還沒有後續文的貼文，新的在前。`}
      >
        {awaiting.length === 0 ? (
          <p className="text-sm">瀏覽滿 {count(FOLLOW_UP_VIEWS)} 的貼文都有後續文了。</p>
        ) : (
          <ul className="flex flex-col">
            {awaiting.map((post) => (
              <li key={post.id} className="flex items-baseline gap-3 border-b py-2.5 last:border-0">
                <PostSummary post={post} />
                <span className="text-muted-foreground ml-auto shrink-0 text-sm tabular-nums">
                  {post.category} · {count(post.views)} 次瀏覽
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="各類貼文"
        hint="哪一類帶來追蹤就多寫那一類。括號是實際次數，次數太少的比例先別當真。"
      >
        <Table label="各類貼文" columns={["分類", "篇數", "瀏覽", "檔案點擊率", "追蹤轉換率"]}>
          {byCategory(posts).map((each) => (
            <tr key={each.category} className="border-b last:border-0">
              <th scope="row" className="w-full py-2.5 text-left font-medium whitespace-nowrap">
                {each.category}
              </th>
              <NumberCell value={count(each.posts)} />
              <NumberCell value={count(each.views)} />
              <NumberCell value={percentWithCount(each.profile, PROFILE_DIGITS)} />
              <NumberCell value={percentWithCount(each.follow, FOLLOW_DIGITS)} />
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="所有貼文">
        <Table label="所有貼文" columns={["貼文", "分類", "瀏覽", "檔案點擊", "追蹤"]}>
          {posts.map((post) => (
            <tr key={post.id} className="border-b last:border-0">
              <td className="w-full max-w-0 min-w-48 py-2.5">
                <PostSummary post={post} />
              </td>
              <NumberCell value={post.category} />
              <NumberCell value={count(post.views)} />
              <NumberCell value={post.profileViews === null ? NO_DATA : count(post.profileViews)} />
              <NumberCell value={post.follows === null ? NO_DATA : count(post.follows)} />
            </tr>
          ))}
        </Table>
      </Section>
    </>
  );
}

/** 做過的實驗，新的在前。讀不到就不列，不擋住成效 */
function Experiments() {
  const { growth } = useGrowth();
  if (!growth || growth.experiments.length === 0) return null;
  return (
    <Section title="實驗" hint="一次只改一件事，看平均每天多幾個追蹤。">
      <ul className="flex flex-col">
        {growth.experiments.map((experiment) => (
          <li key={experiment.startsOn} className="border-b py-4 first:pt-1 last:border-0">
            <ExperimentSummary experiment={experiment} followers={growth.followers} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function ThreadsResults() {
  const { data: posts, error } = useThreadsData<ThreadsPost[]>("/api/threads");

  return (
    <ThreadsMain title="成效">
      {posts && posts.length > 0 ? (
        <>
          <Experiments />
          <Review posts={posts} />
        </>
      ) : (
        <NothingYet
          loading={posts === undefined}
          error={error}
          title="還沒有 Threads 成效"
          hint="跟 Claude 說「更新 Threads 成效」，收完就會出現在這裡。"
        />
      )}
    </ThreadsMain>
  );
}
