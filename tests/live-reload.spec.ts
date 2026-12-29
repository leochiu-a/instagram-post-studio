import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "./posts";

const file = (id: string) => join(process.cwd(), "content/posts", `${id}.md`);

/** 像 Claude 或指令那樣，繞過網頁直接改檔案 */
async function rewrite(id: string, change: (source: string) => string) {
  await writeFile(file(id), change(await readFile(file(id), "utf8")), "utf8");
}

test("檔案被別的程式改了，開著的編輯器自己更新", async ({ page, app }) => {
  const post = await app.seed({ draft: "# 封面\n\n## 第一頁\n\n舊的內文" });
  await page.goto(`/post/${post.id}`);
  await expect(page.getByText("舊的內文").first()).toBeVisible();

  await rewrite(post.id, (source) => source.replace("舊的內文", "改過的內文"));
  await expect(page.getByText("改過的內文").first()).toBeVisible();
  await expect(page.getByText("舊的內文")).toHaveCount(0);
});

test("清單也會更新", async ({ page, app }) => {
  const post = await app.seed();
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(post.title) })).toBeVisible();

  await rewrite(post.id, (source) => source.replace(post.title, `換了名字 ${app.tag}`));
  await expect(page.getByRole("link", { name: new RegExp(`換了名字 ${app.tag}`) })).toBeVisible();
});

test("自己改的字存檔之後不會被讀回來的版本換掉，之後別人改的才會進來", async ({ page, app }) => {
  const post = await app.seed();
  await page.goto(`/post/${post.id}`);
  const title = page.getByLabel("貼文名稱");
  // 結尾的空格存檔時會被整理掉，畫面上要留著，不然接著打字會黏在一起
  await title.fill(`我改的 ${app.tag} `);
  await expect.poll(async () => (await app.read(post.id))?.title).toContain("我改的");
  await page.waitForTimeout(800);
  await expect(title).toHaveValue(`我改的 ${app.tag} `);

  await rewrite(post.id, (source) => source.replace("我改的", "別人改的"));
  await expect(title).toHaveValue(new RegExp(`別人改的 ${app.tag}`));
});

/** 只有尺寸不同的圖，換了沒有看寬度就知道 */
const image = (width: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="100"></svg>`;

test("圖片重新輸出，檔名沒變也會換成新的，存檔的網址不變", async ({ page, app }) => {
  const folder = join(process.cwd(), "public/post-images", app.tag);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "a.svg"), image(300));
  const url = `/post-images/${app.tag}/a.svg`;
  const post = await app.seed({ draft: `# 封面\n\n![](${url})\n\n## 第一頁\n\n內文` });
  await page.goto(`/post/${post.id}`);
  const width = () =>
    page
      .locator(`img[src^="${url}"]`)
      .first()
      .evaluate((node: HTMLImageElement) => node.naturalWidth);
  await expect.poll(width).toBe(300);

  await writeFile(join(folder, "a.svg"), image(500));
  await expect.poll(width).toBe(500);
  expect(await readFile(file(post.id), "utf8")).toContain(`![](${url})`);
});
