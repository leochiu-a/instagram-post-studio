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
