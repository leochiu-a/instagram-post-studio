import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, type Page, test } from "@playwright/test";
import { experimentResult, shiftDay } from "../src/lib/threads/growth";
import { createGrowthFiles } from "../src/lib/threads/growth-files";
import { createSuggestionFiles } from "../src/lib/threads/suggestion-files";
import type { Experiment, FollowerDay, Suggestion } from "../src/lib/threads/types";
import { openThreads } from "./threads-mocks";

const run = promisify(execFile);
const TSX = join(process.cwd(), "node_modules/.bin/tsx");

const reply = (id: string, extra: Partial<Suggestion> = {}, onMyPost = false): Suggestion => ({
  id,
  replyTo: {
    url: `https://www.threads.com/@${id}/post/${id}`,
    text: `${id} 的原文`,
    ...(onMyPost && { onMyPost: true }),
  },
  note: "值得回",
  draft: "草稿",
  status: "open",
  ...extra,
});
const range = (length: number) => Array.from({ length }, (_, index) => index + 1);
const replies = range(8).map((n) => reply(`other${n}`));
const comments = range(5).map((n) => reply(`mine${n}`, {}, true));
const at = (day: number, hour: number) => new Date(2027, 2, day, hour).toISOString();
const NOW = new Date(2027, 2, 10, 9);
const done = (each: Suggestion, doneAt: string): Suggestion => ({
  ...each,
  status: "done",
  doneAt,
});

const post = (id: string, publishAt?: string): Suggestion => ({
  id,
  draft: `${id} 的內容`,
  status: "open",
  publishAt,
});
const wobble = (index: number) => (index % 2 === 0 ? 0 : 4);
const input = ({ id: _id, status: _status, ...rest }: Suggestion) => rest;
const tick = (value: string, y: number) =>
  `<g transform="translate(0,${y + 0.5})"><text>${value}</text></g>`;
const task = (page: Page, name: string) => page.getByRole("region", { name });
const day = (page: Page, date: string) =>
  page.getByRole("list", { name: "最近 7 天" }).getByRole("listitem", { name: date });

test("只列今天要做的量，貼文是排到今天或之前的", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await openThreads(page, "/threads", [
    ...replies,
    ...comments,
    post("tomorrow", "2027-03-11T12:00"),
    post("unscheduled"),
    post("today", "2027-03-10T20:00"),
  ]);
  await expect(task(page, "回別人的貼文").getByRole("listitem")).toHaveCount(5);
  await expect(task(page, "回自己的留言").getByRole("listitem")).toHaveCount(3);
  await expect(task(page, "發一篇").getByRole("listitem")).toHaveCount(1);
  await expect(task(page, "發一篇")).toContainText("today 的內容");
});

test("回完一則就少一則、多記一件，復原會退回去", async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  await openThreads(page, "/threads", replies);
  const section = task(page, "回別人的貼文");
  await expect(section).toContainText("0／5");

  await section.getByRole("button", { name: "other1 的原文" }).click();
  const popup = page.waitForEvent("popup");
  await section.getByRole("button", { name: "複製並打開" }).click();
  await popup;
  await expect(section).toContainText("1／5");
  await expect(section.getByRole("listitem")).toHaveCount(4);

  await page.getByRole("button", { name: "復原" }).click();
  await expect(section).toContainText("0／5");
  await expect(section.getByRole("listitem")).toHaveCount(5);
});

test("跳過不算做了，會補下一則", async ({ page }) => {
  await openThreads(page, "/threads", replies);
  const section = task(page, "回別人的貼文");
  await section.getByRole("button", { name: "other1 的原文" }).click();
  await section.getByRole("button", { name: "跳過" }).click();
  await expect(section).not.toContainText("other1 的原文");
  await expect(section.getByRole("listitem")).toHaveCount(5);
  await expect(section).toContainText("0／5");
});

test("最近 7 天：做滿的打勾，多做的不能補別項，直接在 Threads 發的貼文也算", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await openThreads(
    page,
    "/threads",
    [
      ...replies.slice(0, 5).map((each) => done(each, at(9, 23))),
      ...comments.slice(0, 3).map((each) => done(each, at(9, 0))),
      ...range(7).map((n) => done(reply(`more${n}`), at(8, 12))),
      done(reply("early"), at(10, 0)),
    ],
    { growth: { postedAt: [at(9, 12)] } },
  );
  await expect(day(page, "2027-03-09")).toHaveAccessibleName("2027-03-09，9／9");
  await expect(day(page, "2027-03-08")).toHaveAccessibleName("2027-03-08，5／9");
  await expect(day(page, "2027-03-10")).toHaveAccessibleName("2027-03-10，1／9");
  await expect(page.getByRole("list", { name: "最近 7 天" }).getByRole("listitem")).toHaveCount(7);
});

test("沒有東西可做時說怎麼補，做完的就不再催", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await openThreads(page, "/threads", [], { growth: { postedAt: [at(10, 8)] } });
  await expect(task(page, "回別人的貼文")).toContainText("幫我找可以回的 Threads");
  await expect(task(page, "發一篇").getByLabel("做完了")).toBeVisible();
  await expect(task(page, "發一篇")).not.toContainText("沒有排貼文");
});

test("一週沒收成效才提醒，並列出追蹤數與一週的變化", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const options = {
    growth: {
      followers: [
        { date: "2027-02-24", followers: 1000 },
        { date: "2027-03-03", followers: 1020 },
      ],
    },
  };
  await openThreads(page, "/threads", [], options);
  await expect(page.getByText("1,020 位追蹤者，一週 +20")).toBeVisible();
  await expect(task(page, "收這週的成效")).toHaveCount(0);

  options.growth.followers.pop();
  await page.reload();
  await expect(task(page, "收這週的成效")).toBeVisible();
});

const EXPERIMENT: Experiment = {
  question: "每天做完會不會漲得比較快",
  change: "每天做完三項",
  startsOn: "2027-03-01",
  days: 14,
};
/** 開始前 28 天與實驗期間，每天照 gain 漲 */
function series(gain: (index: number) => number, length: number): FollowerDay[] {
  let followers = 1000;
  return Array.from({ length: length + 1 }, (_, index) => {
    if (index > 0) followers += gain(index - 1);
    return { date: shiftDay("2027-01-31", index), followers };
  });
}

test("實驗：差距大過平常的起伏才說有差，沒跑完不下結論", () => {
  const change = (extra: number) => (index: number) => wobble(index) + (index >= 28 ? extra : 0);

  expect(experimentResult(EXPERIMENT, series(change(10), 42))).toEqual({
    before: 2,
    during: 12,
    measured: 14,
    verdict: "better",
  });
  expect(experimentResult(EXPERIMENT, series(change(-10), 42)).verdict).toBe("worse");
  expect(experimentResult(EXPERIMENT, series(change(1), 42)).verdict).toBe("unclear");
  expect(experimentResult(EXPERIMENT, series(change(10), 41))).toMatchObject({
    measured: 13,
    verdict: "running",
  });
  // 只有一天爆文，平均比較高也不算
  const spike = (index: number) => wobble(index) + (index === 30 ? 100 : 0);
  expect(experimentResult(EXPERIMENT, series(spike, 42)).verdict).toBe("unclear");
  // 中間缺一天，那天和隔天都算不出來，不能當成 0
  const missing = series(change(10), 42).filter(({ date }) => date !== "2027-03-05");
  expect(experimentResult(EXPERIMENT, missing)).toMatchObject({ measured: 12, verdict: "running" });
});

test("今天頁看得到正在跑的實驗", async ({ page }) => {
  await openThreads(page, "/threads", [], {
    growth: { experiments: [EXPERIMENT], followers: series(() => 2, 30) },
  });
  const section = task(page, "正在試的事");
  await expect(section).toContainText(EXPERIMENT.question);
  await expect(section).toContainText("每天 +2.0");
  await expect(section).toContainText("收到 2／14 天的數字");
});

/** 在自己的空資料夾裡跑真的指令，不會碰到 content/threads 裡真正的資料 */
async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "threads-growth-"));
  const save = async (script: string, value: unknown) => {
    await writeFile(join(root, "input.json"), JSON.stringify(value));
    return run(TSX, [join(process.cwd(), `scripts/${script}.ts`), "input.json"], { cwd: root });
  };
  return { root, save, files: createGrowthFiles(root) };
}

test("追蹤數併進舊的，同一天用新的；有一天不對就整批不存", async () => {
  const { save, files } = await workspace();
  await save("threads-followers", [
    { date: "2027-03-02", followers: 11 },
    { date: "2027-03-01", followers: 10 },
  ]);
  await save("threads-followers", [
    { date: "2027-03-02", followers: 12 },
    { date: "2027-03-03", followers: 13 },
  ]);
  const saved = [
    { date: "2027-03-01", followers: 10 },
    { date: "2027-03-02", followers: 12 },
    { date: "2027-03-03", followers: 13 },
  ];
  expect(await files.followers()).toEqual(saved);
  await expect(
    save("threads-followers", [
      { date: "2027-03-04", followers: 14 },
      { date: "2027-02-30", followers: 15 },
    ]),
  ).rejects.toMatchObject({ stderr: expect.stringContaining("2027-02-30") });
  expect(await files.followers()).toEqual(saved);
});

test("一次只能跑一個實驗，跑完才能開始下一個", async () => {
  const { save, files } = await workspace();
  await save("threads-experiment", EXPERIMENT);
  await expect(
    save("threads-experiment", { ...EXPERIMENT, startsOn: "2027-03-14" }),
  ).rejects.toMatchObject({ stderr: expect.stringContaining("2027-03-14 才結束") });
  await expect(save("threads-experiment", { ...EXPERIMENT, days: 3 })).rejects.toMatchObject({
    stderr: expect.stringContaining("days"),
  });
  const next = { ...EXPERIMENT, question: "下一個", startsOn: "2027-03-15" };
  await save("threads-experiment", next);
  expect(await files.experiments()).toEqual([next, EXPERIMENT]);
});

test("送出時記下時間，復原就拿掉；最近送出的還讀得到，跳過的不會", async () => {
  const { root } = await workspace();
  const files = createSuggestionFiles(root);
  await files.add([input(replies[0]), input(replies[1])]);
  const before = new Date().toISOString();
  const { doneAt } = await files.update("other1", { status: "done" });
  expect(doneAt && doneAt >= before).toBe(true);
  await files.update("other2", { status: "skipped" });
  expect((await files.recent()).map(({ id }) => id)).toEqual(["other1"]);
  expect(await files.update("other1", { status: "open" })).not.toHaveProperty("doneAt");
});

test("collect-followers.js 把圖上的線換算回每天的追蹤數，跨年的日期也對", async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 5) });
  await page.route("https://www.threads.com/**", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<div role="button">淨追蹤者人數+3</div>
        <svg width="500" height="200">
          <path d="M0,50L10,49.5L20,40" />
          ${tick("1,000", 100)}${tick("1,200", 0)}${tick("1,100", 50)}
          <g transform="translate(0.5,0)"><text>12月31日</text></g>
        </svg>`,
    }),
  );
  await page.goto("https://www.threads.com/insights");
  const source = await readFile(".claude/skills/threads-growth/collect-followers.js", "utf8");
  const end = source.lastIndexOf("\n({") + 1;
  const result = page.evaluate(
    `(async () => {${source.slice(0, end)}\nreturn ${source.slice(end)}})()`,
  );
  await page.clock.runFor(3000);
  expect(await result).toEqual({
    days: 3,
    rows: [
      { date: "2026-12-31", followers: 1100 },
      { date: "2027-01-01", followers: 1101 },
      { date: "2027-01-02", followers: 1120 },
    ],
    error: null,
  });
});
