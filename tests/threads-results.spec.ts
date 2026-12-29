import { expect, type Page, test } from "@playwright/test";
import { threadsFiles } from "../src/lib/threads/files";
import type { ThreadsPost } from "../src/lib/threads/types";

const post = (id: string, overrides: Partial<ThreadsPost>): ThreadsPost => ({
  id,
  text: `${id} 的內文`,
  postedAt: "2026-12-20T04:00:00.000Z",
  category: "觀點",
  views: 0,
  viewsWhenMeasured: null,
  profileViews: null,
  follows: null,
  ...overrides,
});

const GAME = post("game", {
  category: "自製作品",
  views: 100_000,
  viewsWhenMeasured: 100_000,
  profileViews: 200,
  follows: 30,
});
const REPOST = post("repost", {
  category: "轉貼",
  views: 100_000,
  viewsWhenMeasured: 100_000,
  profileViews: 20,
  follows: 0,
  postedAt: "2026-12-28T04:00:00.000Z",
});
const MAKING_OF = post("making-of", { category: "做法", views: 5_000, followUpOf: "game" });
const NEWS = post("news", { category: "消息", views: 10_000 });
const OPINION = post("opinion", {
  category: "觀點",
  views: 9_999,
  viewsWhenMeasured: 9_999,
  profileViews: 10,
  follows: 2,
});
const POSTS = [REPOST, GAME, MAKING_OF, NEWS, OPINION];

/** 頁面吃假的 API 回應，不讀也不寫 content/threads 裡真正的成效 */
async function open(page: Page, posts: ThreadsPost[]) {
  await page.route("**/api/threads", (route) => route.fulfill({ json: posts }));
  await page.route("**/api/threads/growth", (route) =>
    route.fulfill({ json: { followers: [], experiments: [], postedAt: [] } }),
  );
  await page.goto("/threads/results");
}

const row = (page: Page, table: string, name: string) =>
  page.getByRole("table", { name: table }).getByRole("row", { name });

/** 總覽裡某個標題底下的數字 */
const stat = (page: Page, label: string) =>
  page.getByRole("region", { name: "總覽" }).locator("dt", { hasText: label }).locator("+ dd");

test("總覽把有數據的貼文加總成兩段轉換率", async ({ page }) => {
  await open(page, POSTS);

  await expect(stat(page, "總瀏覽")).toHaveText("224,999");
  // 230 ÷ 209,999；沒有數據的 15,000 次瀏覽不算進分母
  await expect(stat(page, "檔案點擊率")).toHaveText("0.11%");
  // 32 ÷ 230
  await expect(stat(page, "追蹤轉換率")).toHaveText("13.9%");
});

test("沒有數據的貼文標無資料，追蹤是 0 的照樣寫 0", async ({ page }) => {
  await open(page, POSTS);

  // 日期跟內文、分類、瀏覽、檔案點擊、追蹤
  const cells = (name: string) => row(page, "所有貼文", name).getByRole("cell");
  await expect(cells("news 的內文").nth(3)).toHaveText("無資料");
  await expect(cells("news 的內文").nth(4)).toHaveText("無資料");
  await expect(cells("repost 的內文").nth(3)).toHaveText("20");
  await expect(cells("repost 的內文").nth(4)).toHaveText("0");
});

test("全部都沒有數據時，兩個比例都是無資料", async ({ page }) => {
  await open(page, [NEWS]);

  await expect(stat(page, "檔案點擊率")).toHaveText("無資料");
  await expect(stat(page, "追蹤轉換率")).toHaveText("無資料");
});

test("洞察頁停止顯示點擊後，之後多出來的瀏覽不會把點擊率拉低", async ({ page }) => {
  await open(page, [{ ...GAME, views: 400_000 }]);

  await expect(stat(page, "總瀏覽")).toHaveText("400,000");
  await expect(stat(page, "檔案點擊率")).toHaveText("0.20%");
});

test("有檔案點擊、沒有追蹤數的貼文，不算進追蹤轉換率", async ({ page }) => {
  await open(page, [GAME, { ...GAME, id: "no-follows", follows: null }]);

  await expect(stat(page, "追蹤轉換率")).toHaveText("15.0%");
});

test("還沒收過成效時說明怎麼開始", async ({ page }) => {
  await open(page, []);
  await expect(page.getByText("還沒有 Threads 成效")).toBeVisible();
});

test("API 讀得到存檔的成效", async ({ request }) => {
  const response = await request.get("/api/threads");
  expect(response.ok()).toBe(true);
  // 只比對一不一樣：失敗時不把真的成效印出來
  const same = JSON.stringify(await response.json()) === JSON.stringify(await threadsFiles.list());
  expect(same).toBe(true);
});

test("五個分類各有篇數與比例，還沒寫過的分類也列出來", async ({ page }) => {
  await open(page, [
    GAME,
    {
      ...GAME,
      id: "game-2",
      views: 300_000,
      viewsWhenMeasured: 300_000,
      profileViews: 200,
      follows: 10,
    },
    REPOST,
    MAKING_OF,
  ]);

  const table = page.getByRole("table", { name: "各類貼文" });
  await expect(table.getByRole("rowheader")).toHaveText([
    "自製作品",
    "做法",
    "觀點",
    "消息",
    "轉貼",
  ]);
  // 篇數、瀏覽、400 ÷ 400,000、40 ÷ 400；括號是實際次數，樣本太小看得出來
  await expect(row(page, "各類貼文", "自製作品").getByRole("cell")).toHaveText([
    "2",
    "400,000",
    "0.10%（400）",
    "10.0%（40）",
  ]);
  await expect(row(page, "各類貼文", "轉貼").getByRole("cell")).toHaveText([
    "1",
    "100,000",
    "0.02%（20）",
    "0.0%（0）",
  ]);
  await expect(row(page, "各類貼文", "做法").getByRole("cell")).toHaveText([
    "1",
    "5,000",
    "無資料",
    "無資料",
  ]);
  await expect(row(page, "各類貼文", "觀點").getByRole("cell")).toHaveText([
    "0",
    "0",
    "無資料",
    "無資料",
  ]);
});

test("瀏覽滿一萬、還沒有後續文的貼文列在接著寫，補上後續文就消失", async ({ page }) => {
  await open(page, POSTS);
  // game 已經有 making-of，opinion 差一次瀏覽；新的在前
  const items = page.getByRole("region", { name: "接著寫" }).getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("repost 的內文");
  await expect(items.nth(1)).toContainText("news 的內文");

  await open(page, [...POSTS, post("news-2", { category: "做法", followUpOf: "news" })]);
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("repost 的內文");
});

test("沒有要接著寫的貼文時講清楚，不留空白", async ({ page }) => {
  await open(page, [OPINION]);
  await expect(page.getByRole("region", { name: "接著寫" })).toContainText(
    "瀏覽滿 10,000 的貼文都有後續文了",
  );
});
