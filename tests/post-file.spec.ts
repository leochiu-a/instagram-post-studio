import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "./posts";
import { createPostFiles } from "../src/lib/post-files";
import { parsePostFile } from "../src/lib/post-file";

const files = createPostFiles(process.cwd());
const readSource = (id: string) =>
  readFile(join(process.cwd(), "content/posts", `${id}.md`), "utf8");

const CAPTION = '第一段，有 #hashtag。\n\n第二段："引號" 也要留著\n\n#nextjs #golang';
const COMMENT = "官方公告：https://example.com/post";

test("caption 用多行區塊寫進檔案，讀回來一字不差", async ({ app }) => {
  const { id } = await app.seed();
  await files.updateMeta(id, { caption: CAPTION, comment: COMMENT });

  const source = await readSource(id);
  // 給人直接在檔案裡改的，不能擠成一行 "…\n\n…"
  expect(source).toContain("\n  第一段，有 #hashtag。\n");
  const { meta } = parsePostFile(id, source);
  expect(meta.caption).toBe(CAPTION);
  expect(meta.comment).toBe(COMMENT);
});

test("在 studio 改完存檔，caption、留言與 IG 連結都還在", async ({ page, app }) => {
  const { id } = await app.seed();
  const instagram = "https://www.instagram.com/p/abc/";
  await files.updateMeta(id, { caption: CAPTION, comment: COMMENT, aiGenerated: true, instagram });

  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "設定" }).click();
  await page.getByLabel("帳號").fill("@changed.handle");
  await expect.poll(() => app.read(id).then((saved) => saved?.handle)).toBe("@changed.handle");

  const { meta } = parsePostFile(id, await readSource(id));
  expect(meta).toMatchObject({ caption: CAPTION, comment: COMMENT, aiGenerated: true, instagram });
});

test("選主題會更新封面標籤、套用固定配色，並存進檔案", async ({ page, app }) => {
  const { id } = await app.seed();
  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "設定" }).click();

  for (const [topic, theme] of [
    ["AI 開發", "light"],
    ["前端", "dark"],
    ["雙週報", "light"],
    ["產品思維", "blue"],
  ]) {
    await page.getByRole("group", { name: "主題" }).getByRole("button", { name: topic }).click();
    await expect(page.locator("[data-slide-id]").first().getByText(topic)).toBeVisible();
    await expect.poll(() => app.read(id)).toMatchObject({ topic, theme });
  }

  await page.goto("/");
  await expect(page.locator("li", { hasText: id }).getByText(/^BLUE ·/)).toBeAttached();
});

test("在發布面板填的內容會存檔，清單標成已發布", async ({ page, app }) => {
  const { id, title } = await app.seed();
  const instagram = "https://www.instagram.com/p/abc/";
  const published = "2026-12-01T20:30";

  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "發布" }).click();
  const panel = page.locator("#editor-panel");
  await expect(panel.getByText("未發布")).toBeVisible();

  await panel.getByLabel("發布時間").fill(published);
  await panel.getByLabel("貼文連結").fill(instagram);
  await panel.getByLabel("Caption").fill(CAPTION);
  await panel.getByLabel("第一則留言").fill(COMMENT);
  await expect(panel.getByText("已發布")).toBeVisible();
  await expect(panel.getByRole("link", { name: "在 Instagram 開啟" })).toHaveAttribute(
    "href",
    instagram,
  );

  await expect
    .poll(async () => parsePostFile(id, await readSource(id)).meta)
    .toMatchObject({
      caption: CAPTION,
      comment: COMMENT,
      instagram,
      published: new Date(published).toISOString(),
    });

  await page.goto("/");
  await expect(page.getByRole("link", { name: `開啟「${title}」（已發布）` })).toBeVisible();
});

test("在發布面板填預計發布，清單封面標出哪一天；發了就換成已發布", async ({ page, app }) => {
  const { id, title } = await app.seed();
  await page.goto("/");
  const card = page.getByRole("listitem").filter({ hasText: title });
  await expect(card.getByText("未排", { exact: true })).toBeVisible();

  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "發布" }).click();
  await page.getByLabel("預計發布").fill("2027-03-03T18:00");
  await expect
    .poll(async () => parsePostFile(id, await readSource(id)).meta.scheduled)
    .toBe(new Date("2027-03-03T18:00").toISOString());

  await page.goto("/");
  await expect(card.getByText("3/3 週三", { exact: true })).toBeVisible();
  await expect(card.getByText("未排", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: `開啟「${title}」（預計 3/3 週三 18:00 發布）` }),
  ).toBeVisible();

  await files.updateMeta(id, { published: "2027-03-03T10:01:00.000Z" });
  await page.reload();
  await expect(card.getByText("已發布", { exact: true })).toBeVisible();
  await expect(card.getByText("3/3 週三", { exact: true })).toHaveCount(0);
  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "發布" }).click();
  await expect(page.getByLabel("發布時間")).toBeVisible();
  await expect(page.getByLabel("預計發布")).toHaveCount(0);
});

test("studio 開著時 publish-ig 寫回的網址，不會被之後的編輯洗掉", async ({ page, app }) => {
  const { id } = await app.seed();
  await page.goto(`/post/${id}`);
  await page.getByRole("button", { name: "發布" }).click();

  const instagram = "https://www.instagram.com/p/abc/";
  await files.updateMeta(id, { instagram, published: "2026-12-01T04:00:00.000Z" });
  await page.getByLabel("Caption").fill(CAPTION);

  await expect
    .poll(async () => parsePostFile(id, await readSource(id)).meta)
    .toMatchObject({ caption: CAPTION, instagram, published: "2026-12-01T04:00:00.000Z" });
});
