import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { createThreadsFiles } from "../src/lib/threads/files";

const run = promisify(execFile);
const SCRIPT = join(process.cwd(), "scripts/threads-sync.ts");
const TSX = join(process.cwd(), "node_modules/.bin/tsx");

const SANDWORM = {
  id: "Sandworm_1",
  text: "想做個可以操縱沙蟲的遊戲",
  postedAt: "2026-12-27T03:59:00.000Z",
  category: "自製作品" as const,
  views: 1000,
  profileViews: 200,
  follows: 50,
};
/** 存檔後多記一欄：量到檔案點擊那一刻的瀏覽數 */
const SAVED = { ...SANDWORM, viewsWhenMeasured: 1000 };

/** 在自己的空資料夾裡跑真的指令，不會碰到 content/threads 裡真正的成效 */
async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "threads-sync-"));
  return {
    root,
    sync: async (rows: unknown) => {
      await writeFile(join(root, "snapshot.json"), JSON.stringify(rows));
      return run(TSX, [SCRIPT, "snapshot.json"], { cwd: root });
    },
    saved: async () =>
      JSON.parse(await readFile(join(root, "content/threads/posts.json"), "utf8")) as Record<
        string,
        unknown
      >[],
  };
}

test("同一篇再更新一次還是一筆，數字換成新的", async () => {
  const { sync, saved } = await workspace();
  await sync([SANDWORM]);
  await sync([{ ...SANDWORM, views: 1500, follows: 60 }]);

  expect(await saved()).toEqual([{ ...SAVED, views: 1500, viewsWhenMeasured: 1500, follows: 60 }]);
});

test("洞察頁不再顯示的檔案點擊與追蹤，保留上次存的值", async () => {
  const { sync, saved } = await workspace();
  await sync([SANDWORM]);
  await sync([{ ...SANDWORM, views: 1500, profileViews: null, follows: null }]);

  // 瀏覽還在漲，但點擊停在 1000 次瀏覽那時候，之後算比例要用那個分母
  expect(await saved()).toEqual([{ ...SAVED, views: 1500 }]);
});

test("這次只看得到點擊、看不到追蹤時，整組沿用上次的，不混兩次的數字", async () => {
  const { sync, saved } = await workspace();
  await sync([SANDWORM]);
  await sync([{ ...SANDWORM, views: 2000, profileViews: 400, follows: null }]);

  expect(await saved()).toEqual([{ ...SAVED, views: 2000 }]);
});

test("只帶點擊、沒帶瀏覽時不換，免得配到上次的瀏覽", async () => {
  const { sync, saved } = await workspace();
  await sync([SANDWORM]);
  await sync([{ id: SANDWORM.id, profileViews: 400, follows: 90 }]);
  expect(await saved()).toEqual([SAVED]);
});

test("從來沒看過追蹤數的貼文，點擊照樣更新", async () => {
  const { sync, saved } = await workspace();
  await sync([{ ...SANDWORM, follows: null }]);
  await sync([{ ...SANDWORM, views: 2000, profileViews: 400, follows: null }]);
  expect(await saved()).toEqual([
    { ...SAVED, views: 2000, viewsWhenMeasured: 2000, profileViews: 400, follows: null },
  ]);
});

test("追蹤數是 0 就存 0，跟沒有數據分得開", async () => {
  const { sync, saved } = await workspace();
  await sync([
    { ...SANDWORM, id: "zero", follows: 0 },
    { ...SANDWORM, id: "missing", profileViews: null, follows: null },
  ]);

  expect(await saved()).toMatchObject([
    { id: "zero", follows: 0 },
    { id: "missing", profileViews: null, follows: null },
  ]);
});

test("已經分過類的貼文，更新時不用再帶分類與後續文", async () => {
  const { sync, saved } = await workspace();
  const { category: _category, ...numbers } = SANDWORM;
  await sync([
    SANDWORM,
    { ...SANDWORM, id: "making-of", category: "做法", followUpOf: SANDWORM.id },
  ]);
  await sync([numbers, { ...numbers, id: "making-of" }]);

  expect(await saved()).toMatchObject([
    { id: SANDWORM.id, category: "自製作品" },
    { id: "making-of", category: "做法", followUpOf: SANDWORM.id },
  ]);
});

test("更新後印出檔案點擊率跟上次比是多少", async () => {
  const { sync } = await workspace();
  expect((await sync([SANDWORM])).stdout).toContain("檔案點擊率 無資料 → 20.00%");
  // 250 ÷ 1,000
  expect((await sync([{ ...SANDWORM, profileViews: 250 }])).stdout).toContain(
    "檔案點擊率 20.00% → 25.00%",
  );
});

test("後續文標錯了，用 null 清得掉", async () => {
  const { sync, saved } = await workspace();
  await sync([SANDWORM, { ...SANDWORM, id: "other", followUpOf: SANDWORM.id }]);
  await sync([{ id: "other", followUpOf: null }]);

  expect((await saved()).find((post) => post.id === "other")).not.toHaveProperty("followUpOf");
});

test("兩批同時更新，兩批都留著", async () => {
  const { root, saved } = await workspace();
  const ids = Array.from({ length: 20 }, (_, index) => `post-${index}`);
  await Promise.all(ids.map((id) => createThreadsFiles(root).sync([{ ...SANDWORM, id }])));
  expect((await saved()).map(({ id }) => id).toSorted()).toEqual(ids.toSorted());
});

test("只改分類或後續文，成效不動", async () => {
  const { sync, saved } = await workspace();
  await sync([SANDWORM, { ...SANDWORM, id: "a" }, { ...SANDWORM, id: "b", followUpOf: "a" }]);
  await sync([{ ...SANDWORM, views: 5000, profileViews: null, follows: null }]);
  await sync([
    { id: SANDWORM.id, category: "轉貼" },
    { id: "b", followUpOf: SANDWORM.id },
  ]);

  const find = async (id: string) => (await saved()).find((post) => post.id === id);
  expect(await find(SANDWORM.id)).toEqual({ ...SAVED, category: "轉貼", views: 5000 });
  expect(await find("b")).toEqual({ ...SAVED, id: "b", followUpOf: SANDWORM.id });
});

test("存檔依發文時間排，新的在前；不認得的欄位不存", async () => {
  const { sync, saved } = await workspace();
  await sync([
    { ...SANDWORM, id: "old", postedAt: "2026-12-01T00:00:00.000Z", junk: "x" },
    { ...SANDWORM, id: "new", postedAt: "2026-12-28T00:00:00.000Z" },
  ]);

  const posts = await saved();
  expect(posts.map((post) => post.id)).toEqual(["new", "old"]);
  expect(posts[1]).not.toHaveProperty("junk");
});

for (const [name, row, message] of [
  ["新貼文沒有分類", { ...SANDWORM, category: undefined }, "category"],
  ["分類不在五類裡", { ...SANDWORM, category: "其他" }, "category"],
  ["點擊不是數字", { ...SANDWORM, profileViews: "2 百" }, "profileViews"],
  ["追蹤是負的", { ...SANDWORM, follows: -1 }, "follows"],
  ["發文時間看不懂", { ...SANDWORM, postedAt: "昨天" }, "postedAt"],
  ["瀏覽數不是數字", { ...SANDWORM, views: "14 萬" }, "views"],
  ["後續文指到自己", { ...SANDWORM, followUpOf: SANDWORM.id }, "followUpOf"],
  ["後續文指到不存在的貼文", { ...SANDWORM, followUpOf: "nope" }, "followUpOf"],
] as const) {
  test(`${name}就整批不存，並說是哪一篇`, async () => {
    const { sync, saved } = await workspace();
    await sync([{ ...SANDWORM, id: "before" }]);

    const failure = await sync([{ ...SANDWORM, id: "ok" }, row]).catch((error) => error);
    expect(failure.stderr).toContain(message);
    expect(failure.stderr).toContain(SANDWORM.id);
    expect(await saved()).toMatchObject([{ id: "before" }]);
  });
}

test("成效與建議都不進版控", async () => {
  const paths = ["content/threads/posts.json", "content/threads/suggestions.json"];
  const { stdout } = await run("git", ["check-ignore", ...paths]);
  expect(stdout.trim().split("\n")).toEqual(paths);
});
