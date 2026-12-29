import { expect, type Page, test } from "@playwright/test";
import { openThreads } from "./threads-mocks";

const PAGES = [
  ["Instagram", "貼文", "/"],
  ["Instagram", "Reels", "/reels"],
  ["Threads", "今天", "/threads"],
  ["Threads", "回文", "/threads/replies"],
  ["Threads", "貼文排程", "/threads/posts"],
  ["Threads", "成效", "/threads/results"],
  ["Threads", "同行", "/threads/peers"],
] as const;

const menu = (page: Page) => page.getByRole("navigation", { name: "主選單" });
const link = (page: Page, group: string, name: string) =>
  menu(page).getByRole("list", { name: group }).getByRole("link", { name, exact: true });

test("選單分成 Instagram 與 Threads 兩組，每一頁都切得過去，並標出現在在哪", async ({ page }) => {
  await openThreads(page, "/threads", []);
  await expect(menu(page).getByRole("link")).toHaveText(PAGES.map(([, name]) => name));

  for (const [group, name, path] of PAGES) {
    await link(page, group, name).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(menu(page).locator("[aria-current=page]")).toHaveCount(1);
    await expect(link(page, group, name)).toHaveAttribute("aria-current", "page");
  }
});

test("Reels 在自己那一頁，不在貼文頁；看完回得去", async ({ page }) => {
  const reels = page.locator('a[href^="/reel/"]');
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("貼文");
  await expect(reels).toHaveCount(0);

  await page.goto("/reels");
  await reels.first().click();
  await expect(page).toHaveURL(/\/reel\/.+/);
  // 播放頁要整個畫面，不放選單
  await expect(menu(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL("/reels");
});

test("手機上收成一顆按鈕，點開才列出來，換頁就收起來", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openThreads(page, "/threads", []);
  const toggle = page.getByRole("button", { name: "選單" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(menu(page)).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await link(page, "Threads", "貼文排程").click();
  await expect(page).toHaveURL("/threads/posts");
  await expect(menu(page)).toBeHidden();
});
