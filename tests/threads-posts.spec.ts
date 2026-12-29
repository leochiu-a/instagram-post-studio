import { expect, type Page, test } from "@playwright/test";
import type { Suggestion } from "../src/lib/threads/types";
import { clipboard, openThreads } from "./threads-mocks";

const post = (id: string, publishAt?: string): Suggestion => ({
  id,
  note: `${id} 要放的圖`,
  draft: `${id} 的第一句\n\n第二段`,
  publishAt,
  status: "open",
});
const LATER = post("later", "2026-12-31T20:00");
const SOON = post("soon", "2026-12-30T12:00");
const SOMEDAY = post("someday");
const REPLY: Suggestion = {
  id: "reply",
  replyTo: { url: "https://www.threads.com/@a/post/reply", text: "嗨" },
  draft: "回覆",
  status: "open",
};

async function open(page: Page, posts: Suggestion[]) {
  await page.clock.setFixedTime(new Date("2026-12-30T09:00:00"));
  return openThreads(page, "/threads/posts", posts);
}
const row = (page: Page, name: string) => page.getByRole("button", { name });

test("照時間排，還沒排的在最後；回文不在這一頁", async ({ page }) => {
  await open(page, [SOMEDAY, LATER, REPLY, SOON]);

  const items = page.getByRole("main").getByRole("listitem");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("12/30 週三 12:00");
  await expect(items.nth(0)).toContainText("soon 的第一句");
  await expect(items.nth(0)).toContainText("soon 要放的圖");
  await expect(items.nth(1)).toContainText("12/31 週四 20:00");
  await expect(items.nth(2)).toContainText("還沒排時間");
});

test("改時間會存起來，收起來才重新排序，清掉就變成還沒排", async ({ page }) => {
  const changes = await open(page, [SOON, LATER]);
  await row(page, "soon 的第一句").click();
  const items = page.getByRole("main").getByRole("listitem");
  const time = page.getByLabel("什麼時候發");
  await time.fill("2027-01-02T12:00");
  await time.blur();
  // 攤開的那篇留在原位，按鈕才不會在手底下跑掉
  await expect(items.nth(0)).toContainText("1/2 週六 12:00");
  await row(page, "soon 的第一句").click();
  await expect(items.nth(1)).toContainText("1/2 週六 12:00");

  await row(page, "soon 的第一句").click();
  await time.fill("");
  await time.blur();
  await expect(items.nth(1)).toContainText("還沒排時間");
  expect(changes).toEqual([
    ["soon", { publishAt: "2027-01-02T12:00" }],
    ["soon", { publishAt: "" }],
  ]);
});

test("改完時間直接按複製並打開，一次就有反應", async ({ page }) => {
  await open(page, [SOON, LATER]);
  await row(page, "soon 的第一句").click();
  await page.getByLabel("什麼時候發").fill("2027-01-02T12:00");
  // 真人按下到放開大約這麼久，這段時間裡時間已經存好了
  await page.getByRole("button", { name: "複製並打開" }).click({ delay: 200 });

  await expect(row(page, "soon 的第一句")).toHaveCount(0);
  expect(await clipboard(page)).toBe(SOON.draft);
});

for (const [name, change] of [
  ["只刪掉其中一格", (page: Page) => page.keyboard.press("Backspace")],
  ["年份只打了一位", (page: Page) => page.getByLabel("什麼時候發").fill("0002-12-30T12:00")],
] as const) {
  test(`時間${name}就離開，恢復成原本的，不會變成沒排`, async ({ page }) => {
    const changes = await open(page, [SOON]);
    await row(page, "soon 的第一句").click();
    const time = page.getByLabel("什麼時候發");
    await time.focus();
    await change(page);
    await time.blur();

    await expect(time).toHaveValue("2026-12-30T12:00");
    expect(changes).toEqual([]);
  });
}

test("頁面一直開著，時間到了也會標出來", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-30T11:59:00") });
  await openThreads(page, "/threads/posts", [SOON]);
  const item = page.getByRole("main").getByRole("listitem");
  await expect(item).toContainText("soon 的第一句");
  await expect(item).not.toContainText("時間到了");
  await page.clock.runFor(120_000);
  await expect(item).toContainText("時間到了");
});

test("時間到了會標出來", async ({ page }) => {
  await open(page, [post("due", "2026-12-30T09:00"), SOON]);
  await expect(page.getByRole("main").getByRole("listitem").nth(0)).toContainText("時間到了");
  await expect(page.getByRole("main").getByRole("listitem").nth(1)).not.toContainText("時間到了");
});

test("複製並打開：帶走整篇草稿、打開 Threads，那篇從清單消失", async ({ page }) => {
  const changes = await open(page, [SOON]);
  await row(page, "soon 的第一句").click();
  await expect(page.getByRole("textbox", { name: "貼文草稿" })).toHaveValue(SOON.draft);

  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "複製並打開" }).click();
  await expect(await popup).toHaveURL("https://www.threads.com/");
  await expect(page.getByText("目前沒有要發的")).toBeVisible();
  expect(changes).toEqual([["soon", { status: "done", draft: SOON.draft }]]);
  expect(await clipboard(page)).toBe(SOON.draft);
});

test("發完 Threads 就出現在同步到 X，帶過去的是整篇文字，今天頁也看得到", async ({ page }) => {
  const changes = await open(page, [SOON]);
  const queue = page.getByRole("region", { name: "同步到 X" });
  await expect(row(page, "soon 的第一句")).toBeVisible();
  await expect(queue).toBeHidden();

  await row(page, "soon 的第一句").click();
  const threads = page.waitForEvent("popup");
  await page.getByRole("button", { name: "複製並打開" }).click();
  await threads;
  await expect(queue).toContainText("soon 的第一句");
  await expect(queue).toContainText("soon 要放的圖");
  await page.getByRole("link", { name: "今天" }).click();
  await expect(page.getByRole("heading", { name: "今天", level: 1 })).toBeVisible();

  const x = page.waitForEvent("popup");
  await queue.getByRole("button", { name: "帶到 X" }).click();
  const url = new URL((await x).url());
  expect(url.origin + url.pathname).toBe("https://x.com/intent/post");
  expect(url.searchParams.get("text")).toBe(SOON.draft);
  await expect(queue).toBeHidden();
  expect(changes.at(-1)).toEqual(["soon", { x: "done" }]);
});

test("不發到 X 的收掉，按復原會回來；存不進去就不打開 X", async ({ page }) => {
  const options: { failWith?: string } = {};
  await page.clock.setFixedTime(new Date("2026-12-30T09:00:00"));
  const sent: Suggestion = { ...SOON, status: "done", doneAt: "2026-12-30T01:00:00.000Z" };
  await openThreads(page, "/threads/posts", [sent], options);
  const queue = page.getByRole("region", { name: "同步到 X" });
  await queue.getByRole("button", { name: "不發" }).click();
  await expect(queue).toBeHidden();
  await page.getByRole("button", { name: "復原" }).click();
  await expect(queue).toBeVisible();

  options.failWith = "寫不進去";
  await queue.getByRole("button", { name: "帶到 X" }).click();
  await expect(page.getByText("寫不進去")).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
});
