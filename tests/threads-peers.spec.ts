import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, type Page, test } from "@playwright/test";
import type { PeerReview } from "../src/lib/threads/types";

const run = promisify(execFile);
const SCRIPT = join(process.cwd(), "scripts/threads-peers.ts");
const TSX = join(process.cwd(), "node_modules/.bin/tsx");

const REVIEW: PeerReview = {
  checkedOn: "2027-03-01",
  gaps: [{ title: "開頭太長", detail: "第一句先講結果" }],
  peers: [
    {
      handle: "maker.one",
      followers: 12_000,
      recentViews: 2_345_000,
      does: "每週一篇教學",
      learn: "附上完整步驟",
      posts: [{ id: "Post_1", text: "先講結論\n第二行", likes: 1234, why: "第一句就有答案" }],
    },
    {
      handle: "maker_two",
      followers: 4321,
      recentViews: null,
      does: "只發圖",
      learn: "圖先放結果",
      posts: [],
    },
  ],
};

async function openPeers(page: Page, response: { status?: number; json: unknown }) {
  await page.route("**/api/threads/peers", (route) => route.fulfill(response));
  await page.goto("/threads/peers");
}

test("列出你跟他們的差別，和每個帳號的做法、可以學的地方、值得看的貼文", async ({ page }) => {
  await openPeers(page, { json: REVIEW });
  await expect(page.getByText("2027-03-01")).toBeVisible();

  const gaps = page.getByRole("region", { name: "你跟他們的差別" });
  await expect(gaps.getByRole("listitem")).toHaveText(["開頭太長第一句先講結果"]);

  const one = page.getByRole("region", { name: "@maker.one" });
  await expect(one).toContainText("1.2萬 位粉絲 · 近期 234.5萬 次瀏覽");
  await expect(one).toContainText("每週一篇教學");
  await expect(one).toContainText("附上完整步驟");
  await expect(one.getByRole("link", { name: "@maker.one" })).toHaveAttribute(
    "href",
    "https://www.threads.com/@maker.one",
  );
  const post = one.getByRole("listitem");
  await expect(post).toContainText("第一句就有答案");
  await expect(post).toContainText("1,234 讚");
  await expect(post.getByRole("link", { name: "先講結論" })).toHaveAttribute(
    "href",
    "https://www.threads.com/@maker.one/post/Post_1",
  );
});

test("沒有讀到近期瀏覽的帳號只列粉絲數，不寫成 0", async ({ page }) => {
  await openPeers(page, { json: REVIEW });
  const two = page.getByRole("region", { name: "@maker_two" });
  await expect(two).toContainText("4,321 位粉絲");
  await expect(two).not.toContainText("次瀏覽");
});

test("還沒有資料時說怎麼開始，讀取失敗時說原因", async ({ page }) => {
  await openPeers(page, { json: null });
  await expect(page.getByText("跟 Claude 說「更新同行」")).toBeVisible();

  await openPeers(page, { status: 500, json: { error: "檔案壞了" } });
  await expect(page.getByText("檔案壞了")).toBeVisible();
});

const CALL_API = `
  import(${JSON.stringify(join(process.cwd(), "src/app/api/threads/peers/route.ts"))})
    .then(({ GET }) => GET())
    .then(async (response) => console.log(JSON.stringify([response.status, await response.json()])));
`;

/** 在自己的空資料夾裡跑真的指令，不會碰到 content/threads 裡真正的資料 */
async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "threads-peers-"));
  const saveText = async (source: string) => {
    await writeFile(join(root, "peers-new.json"), source);
    return run(TSX, [SCRIPT, "peers-new.json"], { cwd: root });
  };
  return {
    root,
    saveText,
    save: (review: unknown) => saveText(JSON.stringify(review)),
    /** 頁面讀的那支 API，在這個資料夾裡跑 */
    api: async () => {
      await writeFile(join(root, "call-api.ts"), CALL_API);
      const tsconfig = join(process.cwd(), "tsconfig.json");
      const { stdout } = await run(TSX, ["--tsconfig", tsconfig, "call-api.ts"], { cwd: root });
      return JSON.parse(stdout) as unknown;
    },
    saved: async () =>
      JSON.parse(await readFile(join(root, "content/threads/peers.json"), "utf8")) as unknown,
  };
}

test("更新同行是整份換掉", async () => {
  const { save, saved } = await workspace();
  await save(REVIEW);
  const next = { ...REVIEW, checkedOn: "2027-03-08", peers: [REVIEW.peers[1]] };
  await save(next);
  expect(await saved()).toEqual(next);
});

test("頁面的 API 讀的是存好的那一份，還沒存過是 null，檔案壞了說是哪個檔案", async () => {
  const { root, save, api } = await workspace();
  expect(await api()).toEqual([200, null]);
  await save(REVIEW);
  expect(await api()).toEqual([200, REVIEW]);

  await writeFile(join(root, "content/threads/peers.json"), '{"checkedOn": ');
  expect(await api()).toEqual([
    500,
    { error: expect.stringMatching(/content\/threads\/peers\.json 不是正確的 JSON/) },
  ]);
});

test("不是 JSON 就說是哪個檔案", async () => {
  const { saveText } = await workspace();
  await expect(saveText("{壞掉")).rejects.toMatchObject({
    stderr: expect.stringContaining("peers-new.json 不是正確的 JSON"),
  });
});

const [ONE] = REVIEW.peers;
const withPeer = (change: object) => ({ ...REVIEW, peers: [{ ...ONE, ...change }] });
const withPost = (change: object) => withPeer({ posts: [{ ...ONE.posts[0], ...change }] });
for (const [index, [field, review]] of (
  [
    ["checkedOn", { ...REVIEW, checkedOn: "昨天" }],
    ["checkedOn", { ...REVIEW, checkedOn: "2027-02-31" }],
    ["checkedOn", { ...REVIEW, checkedOn: ["2027-02-01"] }],
    ["要是一個 JSON 物件", null],
    ["gaps", { ...REVIEW, gaps: [{ title: "只有標題" }] }],
    ["gaps", { ...REVIEW, gaps: [null] }],
    ["peers", { ...REVIEW, peers: [] }],
    ["第 1 個帳號", { ...REVIEW, peers: [null] }],
    ["第 1 個帳號：handle", withPeer({ handle: undefined })],
    ["handle", withPeer({ handle: "@maker.one" })],
    ["followers", withPeer({ followers: "1.3 萬" })],
    ["recentViews", withPeer({ recentViews: undefined })],
    ["does", withPeer({ does: "" })],
    ["learn", withPeer({ learn: undefined })],
    ["posts", withPeer({ posts: [null] })],
    ["posts", withPost({ id: "https://www.threads.com/x" })],
    ["posts", withPost({ text: "" })],
    ["posts", withPost({ likes: null })],
    ["posts", withPost({ why: "" })],
  ] as const
).entries()) {
  test(`${field} 不對就不存，留著上一份（${index + 1}）`, async () => {
    const { save, saved } = await workspace();
    await save(REVIEW);
    await expect(save(review)).rejects.toMatchObject({ stderr: expect.stringContaining(field) });
    expect(await saved()).toEqual(REVIEW);
  });
}

/** Threads 個人頁上會用到的部分。數字和「萬」中間是不換行空白 */
const PROFILE = `
  <meta name="description" content="1.2\u00a0萬 位粉絲 · 一起學做菜">
  <title>maker.one</title>
  <p>34.5\u00a0萬 次最近瀏覽次數</p>
  ${[
    ["maker.one", "Small", "第一篇", "3", ""],
    ["maker.one", "Big", "食譜在 example.com/soup 裡", "1.1\u00a0萬", "1,234"],
    ["maker.one", "Answer", "正在回覆 @someone", "9 萬", ""],
    ["someone", "Theirs", "別人的貼文", "8 萬", ""],
  ]
    .map(
      ([author, id, text, likes, replies]) => `<div data-pressable-container>
        <div>${author}</div>
        <a href="/@${author}/post/${id}"><time datetime="2027-01-01T00:00:00.000Z">1天</time></a>
        <div>${text}</div>
        <div role="button"><svg title="讚"></svg>${likes}</div>
        <div role="button"><svg title="回覆"></svg>${replies}</div>
      </div>`,
    )
    .join("")}
`;

test("collect-peer.js 讀得到粉絲、瀏覽和他自己的主文，讚多的在前", async ({ page }) => {
  await page.clock.install();
  await page.route("https://www.threads.com/**", (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: PROFILE }),
  );
  await page.goto("https://www.threads.com/@maker.one");
  const source = await readFile(".claude/skills/threads-growth/collect-peer.js", "utf8");
  // javascript_tool 回傳最後一個運算式；這裡要自己把它 return 出來
  const at = source.lastIndexOf("\n({") + 1;
  const result = page.evaluate(
    `(async () => {${source.slice(0, at)}\nreturn ${source.slice(at)}})()`,
  );
  await page.clock.runFor(20_000);

  expect(await result).toMatchObject({
    handle: "@maker.one",
    followers: 12_000,
    recentViews: 345_000,
    seen: 2,
    top: [
      { id: "Big", likes: 11_000, replies: 1234, text: expect.stringContaining("（連結）") },
      { id: "Small", likes: 3, replies: 0 },
    ],
  });
});
