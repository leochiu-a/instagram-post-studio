import { expect, test } from "./posts";
import { createPostFiles } from "../src/lib/post-files";
import { emptyMeta } from "../src/lib/post-file";
import { byPublishTime } from "../src/lib/publication";

const files = createPostFiles(process.cwd());

const dated = (created: string, dates: { scheduled?: string; published?: string }) => ({
  ...emptyMeta(`2027-01-${created}T00:00:00.000Z`),
  ...dates,
});

test("清單列出貼文，點進去才是編輯器", async ({ page, app }) => {
  const post = await app.seed();
  await page.goto("/");

  await page.getByRole("link", { name: new RegExp(post.title) }).click();
  await expect(page).toHaveURL(`/post/${post.id}`);
  await expect(page.getByLabel("貼文名稱")).toHaveValue(post.title);
  await expect(page.locator(`[data-slide-id="${post.slides[0].id}"]`)).toBeVisible();
  // 編輯器左邊有自己的面板切換，不放主選單
  await expect(page.getByRole("navigation", { name: "主選單" })).toHaveCount(0);

  await page.getByRole("link", { name: "貼文清單" }).click();
  await expect(page).toHaveURL("/");
});

test("新增的貼文會進到清單，改名字清單也跟著變", async ({ page, app }) => {
  const title = `第二篇 ${app.tag}`;
  await page.goto("/");
  await expect(page.getByRole("button", { name: "新增貼文" })).toBeEnabled();

  await page.getByRole("button", { name: "新增貼文" }).click();
  await expect(page).toHaveURL(/\/post\/.+/);
  // 檔名可以是中文，在網址上是 percent-encoded 的，解回來才對得上磁碟上的檔案
  const id = decodeURIComponent(new URL(page.url()).pathname.split("/").pop() ?? "");

  await page.getByLabel("貼文名稱").fill(title);
  await page.getByRole("link", { name: "貼文清單" }).click();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();

  // 重新整理後還在，才算真的寫進 content/posts 而不是只活在記憶體裡
  await expect.poll(() => app.read(id).then((saved) => saved?.title)).toBe(title);
  await page.reload();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
});

test("照發文時間排：沒排的最前面，再來是預計的，最後是發過的，新的在前", () => {
  const undatedNew = dated("09", {});
  const undatedOld = dated("01", {});
  const later = dated("02", { scheduled: "2027-02-05T10:00:00.000Z" });
  const sooner = dated("08", { scheduled: "2027-02-03T18:00:00+08:00" });
  // 比預計的晚發，看的是真的發出去的時間
  const recent = dated("03", {
    scheduled: "2027-01-10T10:00:00.000Z",
    published: "2027-02-01T10:00:00.000Z",
  });
  const old = dated("07", { published: "2027-01-20T10:00:00.000Z" });

  expect([old, sooner, undatedOld, recent, later, undatedNew].toSorted(byPublishTime)).toEqual([
    undatedNew,
    undatedOld,
    later,
    sooner,
    recent,
    old,
  ]);
});

test("在編輯器改了預計發布，回到清單就換位置", async ({ page, app }) => {
  const { id, title } = await app.seed();
  await files.updateMeta(id, { scheduled: "2099-01-01T10:00:00.000Z" });
  await page.goto("/");
  // 別的測試也在同一個清單放貼文，所以只跟真的貼文比：最早發的那篇
  const names = () =>
    page
      .getByRole("link", { name: /^開啟「/ })
      .evaluateAll((links) => links.map((link) => link.getAttribute("aria-label") ?? ""));
  const place = async () => {
    const all = await names();
    const mine = all.findIndex((name) => name.includes(title));
    return mine < all.findIndex((name) => name.includes("已發布")) ? "前面" : "後面";
  };
  const card = page.getByRole("link", { name: new RegExp(title) });
  await expect(card).toBeVisible();
  expect(await place()).toBe("前面");

  await card.click();
  await page.getByRole("button", { name: "發布" }).click();
  await page.getByLabel("預計發布").fill("2001-01-01T18:00");
  await page.getByRole("link", { name: "貼文清單" }).click();
  await expect(card).toBeVisible();
  expect(await place()).toBe("後面");
});

test("刪除要先確認，取消就不會動到檔案", async ({ page, app }) => {
  const post = await app.seed();
  await page.goto("/");

  await page.getByRole("button", { name: `刪除「${post.title}」` }).click();
  await expect(page.getByRole("alertdialog")).toContainText(post.title);

  await page.getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(page.getByRole("link", { name: new RegExp(post.title) })).toBeVisible();
  expect(await app.read(post.id)).not.toBeNull();
});

test("確認之後貼文會被刪掉，直接開它的網址會顯示找不到", async ({ page, app }) => {
  const post = await app.seed();
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(post.title) })).toBeVisible();

  await page.getByRole("button", { name: `刪除「${post.title}」` }).click();
  await page.getByRole("button", { name: "刪除", exact: true }).click();
  await expect(page.getByRole("link", { name: new RegExp(post.title) })).toBeHidden();
  await expect.poll(() => app.read(post.id)).toBeNull();

  await page.goto(`/post/${post.id}`);
  await expect(page.getByText("找不到這篇貼文")).toBeVisible();
});
