import { toLocalInput } from "../publication";
import type { Experiment, FollowerDay, Suggestion } from "./types";

/** 每天做到這個量就算做完。固定下來，之後才比得出來有沒有用 */
export const DAILY_GOALS = { post: 1, reply: 5, comment: 3 } as const;
export type Task = keyof typeof DAILY_GOALS;
export type Progress = Record<Task, number>;

export const DAILY_TOTAL = Object.values(DAILY_GOALS).reduce((total, goal) => total + goal, 0);

/** 本機日期 `2026-12-29` */
export const dayOf = (iso: string) => toLocalInput(iso).slice(0, 10);

/** 日期往後幾天，負的往前。用 UTC 算，日光節約時間才不會差一天 */
export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const taskOf = ({ replyTo }: Suggestion): Task => {
  if (!replyTo) return "post";
  return replyTo.onMyPost ? "comment" : "reply";
};

/** 某一天做了幾則。`postedAt` 是洞察頁收到的貼文，沒有經過排程直接發的也算 */
export function progressOn(day: string, done: Suggestion[], postedAt: string[]): Progress {
  const count = (task: Task) =>
    done.filter((each) => each.doneAt && dayOf(each.doneAt) === day && taskOf(each) === task)
      .length;
  return {
    post: Math.max(count("post"), postedAt.filter((time) => dayOf(time) === day).length),
    reply: count("reply"),
    comment: count("comment"),
  };
}

/** 做了幾件，超過目標的不多算：多回的留言補不了沒發的貼文 */
export const doneCount = (progress: Progress) =>
  (Object.keys(DAILY_GOALS) as Task[]).reduce(
    (total, task) => total + Math.min(progress[task], DAILY_GOALS[task]),
    0,
  );

/** 實驗跟開始前這麼多天比 */
export const BASELINE_DAYS = 28;

const mean = (values: number[]) =>
  values.reduce((total, value) => total + value, 0) / values.length;
/** 平均值的誤差（平方）。漲粉大多集中在爆文那幾天，誤差通常很大 */
function squaredError(values: number[]) {
  const average = mean(values);
  return (
    values.reduce((total, value) => total + (value - average) ** 2, 0) /
    (values.length - 1) /
    values.length
  );
}

export interface ExperimentResult {
  /** 平均每天多幾個追蹤，還沒有數字就是 null */
  before: number | null;
  during: number | null;
  /** 收到幾天的數字了 */
  measured: number;
  verdict: "running" | "better" | "worse" | "unclear";
}

/** 開始前與實驗期間每天漲多少。差距要大過平常的起伏，才說有差 */
export function experimentResult(
  { startsOn, days }: Experiment,
  followers: FollowerDay[],
): ExperimentResult {
  const byDay = new Map(followers.map((each) => [each.date, each.followers]));
  const gains = (from: string, length: number) =>
    Array.from({ length }, (_, index) => shiftDay(from, index)).flatMap((day) => {
      const today = byDay.get(day);
      const yesterday = byDay.get(shiftDay(day, -1));
      return today === undefined || yesterday === undefined ? [] : [today - yesterday];
    });
  const before = gains(shiftDay(startsOn, -BASELINE_DAYS), BASELINE_DAYS);
  const during = gains(startsOn, days);
  const result = {
    before: before.length > 0 ? mean(before) : null,
    during: during.length > 0 ? mean(during) : null,
    measured: during.length,
  };
  if (during.length < days) return { ...result, verdict: "running" };
  if (before.length < 2 || during.length < 2) return { ...result, verdict: "unclear" };
  const difference = mean(during) - mean(before);
  const noise = 2 * Math.sqrt(squaredError(before) + squaredError(during));
  if (Math.abs(difference) <= noise) return { ...result, verdict: "unclear" };
  return { ...result, verdict: difference > 0 ? "better" : "worse" };
}
