import { execFile } from "node:child_process";
import { mkdtemp, open, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { updateSuggestion } from "../src/lib/threads/suggestion-api";
import { createSuggestionFiles, suggestionFiles } from "../src/lib/threads/suggestion-files";

const run = promisify(execFile);
const SCRIPT = join(process.cwd(), "scripts/threads-suggest.ts");
const TSX = join(process.cwd(), "node_modules/.bin/tsx");

const reply = (id: string) => ({
  replyTo: { url: `https://www.threads.com/@someone/post/${id}`, text: "AI 怎麼做遊戲？" },
  note: "很多人在問",
  draft: "先從一個畫面開始",
});
const POST = { id: "making-of", draft: "沙蟲是這樣做的" };

/** 在自己的空資料夾裡跑真的指令，不會碰到 content/threads 裡真正的建議 */
async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "threads-suggest-"));
  const files = createSuggestionFiles(root);
  return {
    root,
    files,
    suggest: async (rows: unknown) => {
      await writeFile(join(root, "today.json"), JSON.stringify(rows));
      return run(TSX, [SCRIPT, "today.json"], { cwd: root });
    },
    update: (id: string, body: unknown) =>
      updateSuggestion(
        id,
        new Request("http://localhost", { method: "PATCH", body: JSON.stringify(body) }),
        files,
      ),
    saved: async () =>
      JSON.parse(await readFile(join(root, "content/threads/suggestions.json"), "utf8")) as Record<
        string,
        unknown
      >[],
  };
}

test("存進去的建議照原本的順序列出來，回覆用對方貼文的 id", async () => {
  const { suggest, files } = await workspace();
  await suggest([reply("Reply_1"), POST]);

  expect(await files.list()).toEqual([
    { id: "Reply_1", ...reply("Reply_1"), status: "open" },
    { ...POST, status: "open" },
  ]);
});

test("新的一批換掉沒處理的回文，處理過的不再出現", async () => {
  const { suggest, update, files, saved } = await workspace();
  await suggest([reply("sent"), reply("skipped"), reply("stale"), reply("again")]);
  await update("sent", { status: "done", draft: "我改過的句子" });
  await update("skipped", { status: "skipped" });

  const { stdout } = await suggest([
    reply("sent"),
    reply("skipped"),
    reply("fresh"),
    reply("again"),
  ]);
  // 順序照新的一批：最值得先回的在前面
  expect((await files.list()).map(({ id }) => id)).toEqual(["fresh", "again"]);
  expect(stdout).toContain("sent、skipped、again");
  // 送出的版本留著，下次寫稿照這個口氣
  expect(await saved()).toMatchObject([
    { id: "sent", status: "done", draft: "我改過的句子" },
    { id: "skipped", status: "skipped" },
    { id: "fresh", status: "open" },
    { id: "again", status: "open" },
  ]);
});

test("改到一半的回文，新的一批有沒有帶到都留著", async () => {
  const { suggest, update, files, saved } = await workspace();
  await suggest([reply("edited"), reply("included"), reply("sent"), reply("stale")]);
  await update("edited", { draft: "改到一半" });
  await update("included", { draft: "也改到一半" });
  await update("sent", { status: "done" });

  await suggest([reply("fresh"), reply("included")]);
  expect(await files.list()).toMatchObject([
    { id: "edited", draft: "改到一半" },
    { id: "included", draft: "也改到一半" },
    { id: "fresh" },
  ]);
  // 新的一批沒帶到，送過的紀錄還是要在，才不會又被建議一次
  expect((await saved()).map(({ id }) => id)).toContain("sent");
});

test("指令和網站同時寫，兩邊的都留著", async () => {
  const { suggest, files } = await workspace();
  const ids = Array.from({ length: 60 }, (_, index) => `post-${index}`);
  await suggest(ids.map((id) => ({ id, draft: "原本的" })));

  // 真的另外開一個程式跑指令，網站這邊一直改到它跑完
  const finished = new AbortController();
  const command = suggest([{ id: "added", draft: "新加的" }]).finally(() => finished.abort());
  let round = 0;
  const site = (async () => {
    while (!finished.signal.aborted) {
      round += 1;
      await Promise.all(ids.map((id) => files.update(id, { draft: `第 ${round} 次改` })));
    }
  })();
  await Promise.all([command, site]);

  expect((await files.list()).map(({ draft }) => draft)).toEqual([
    ...ids.map(() => `第 ${round} 次改`),
    "新加的",
  ]);
});

test("存檔是整個換掉，正在讀的人讀到的還是完整的舊內容", async () => {
  const { suggest, update, root } = await workspace();
  await suggest([POST]);
  const reading = await open(join(root, "content/threads/suggestions.json"));
  await update(POST.id, { draft: "改過" });
  expect(JSON.parse(await reading.readFile("utf8"))).toMatchObject([{ draft: POST.draft }]);
  await reading.close();
});

test("上次寫到一半就中斷，會說要刪掉哪個檔案", async () => {
  const { suggest, update, root } = await workspace();
  await suggest([POST]);
  await writeFile(join(root, "content/threads/suggestions.json.lock"), "");

  const response = await update(POST.id, { draft: "改過" });
  expect(response.status).toBe(503);
  expect((await response.json()).error).toContain("suggestions.json.lock");
});

test("剛好 500 字放得進去，也標得成處理過", async () => {
  const { suggest, update } = await workspace();
  await suggest([{ ...POST, draft: "字".repeat(500) }]);
  expect((await update(POST.id, { status: "done" })).status).toBe(200);
});

test("排好的貼文不會被新的一批換掉，只加貼文也不會清掉回文", async () => {
  const { suggest, files } = await workspace();
  await suggest([reply("first"), { ...POST, publishAt: "2026-12-30T12:00" }]);
  await suggest([{ id: "second-post", draft: "第二篇" }]);
  expect((await files.list()).map(({ id }) => id)).toEqual(["first", "making-of", "second-post"]);

  await suggest([reply("next")]);
  expect((await files.list()).map(({ id }) => id)).toEqual(["making-of", "second-post", "next"]);
});

test("排的時間存得進去也清得掉", async () => {
  const { suggest, update, files } = await workspace();
  await suggest([POST]);
  await update(POST.id, { publishAt: "2026-12-30T12:00" });
  expect((await files.list())[0].publishAt).toBe("2026-12-30T12:00");
  await update(POST.id, { publishAt: "" });
  expect((await files.list())[0]).toEqual({ ...POST, status: "open" });
});

test("發到 X 了沒存得進去也清得掉，退回去重發就重新決定", async () => {
  const { suggest, update, files } = await workspace();
  await suggest([POST]);
  await update(POST.id, { status: "done" });
  await update(POST.id, { x: "done" });
  expect((await files.recent())[0].x).toBe("done");
  await update(POST.id, { x: "" });
  expect((await files.recent())[0]).not.toHaveProperty("x");

  await update(POST.id, { x: "skipped" });
  await update(POST.id, { status: "open" });
  expect((await files.list())[0]).toEqual({ ...POST, status: "open" });
});

test("同時送兩個修改，兩個都留著", async () => {
  const { suggest, update, files, saved } = await workspace();
  await suggest([POST, reply("other")]);
  await Promise.all([
    update(POST.id, { draft: "改過" }),
    update(POST.id, { status: "done" }),
    update("other", { draft: "也改過" }),
  ]);
  expect(await saved()).toMatchObject([
    { id: POST.id, draft: "改過", status: "done" },
    { id: "other", draft: "也改過" },
  ]);
  expect(await files.list()).toHaveLength(1);
});

for (const [name, row, message] of [
  [
    "回覆的網址不是 Threads 貼文",
    { ...reply("x"), replyTo: { url: "https://example.com/@a/post/x", text: "嗨" } },
    "url",
  ],
  [
    "回覆的網址是別的協定",
    { ...reply("x"), replyTo: { url: "javascript:alert(1)", text: "嗨" } },
    "url",
  ],
  ["沒有原文", { ...reply("x"), replyTo: { ...reply("x").replyTo, text: "" } }, "text"],
  ["沒有草稿", { ...POST, draft: " " }, "draft"],
  ["草稿超過 Threads 的 500 字", { ...POST, draft: "字".repeat(501) }, "draft"],
  ["貼文沒有 id", { draft: "嗨" }, "id"],
  ["貼文 id 不能放進網址", { ...POST, id: "a/b?c" }, "id"],
  ["回文沒說為什麼值得回", { ...reply("no-note"), note: undefined }, "note"],
  ["日期不存在", { ...POST, publishAt: "2026-02-30T12:00" }, "publishAt"],
  ["時間不對", { ...POST, publishAt: "明天中午" }, "publishAt"],
  ["同一批重複", reply("ok"), "重複"],
] as const) {
  test(`${name}就整批不存`, async () => {
    const { suggest, files } = await workspace();
    await suggest([reply("before")]);

    const failure = await suggest([reply("ok"), row]).catch((error) => error);
    expect(failure.stderr).toContain(message);
    expect((await files.list()).map(({ id }) => id)).toEqual(["before"]);
  });
}

test("改的內容不對或找不到那則，不會動到檔案", async () => {
  const { suggest, update, files } = await workspace();
  await suggest([POST]);

  for (const changes of [
    { status: "sent" },
    { draft: 1 },
    { publishAt: "明天" },
    { x: "sent" },
    { status: "done", draft: " " },
    { status: "done", draft: "還有【待補：哪裡】" },
    { status: "done", draft: "字".repeat(501) },
  ]) {
    expect((await update(POST.id, changes)).status).toBe(400);
  }
  expect((await update("nope", { status: "done" })).status).toBe(404);
  expect(await files.list()).toEqual([{ ...POST, status: "open" }]);
});

test("API 讀得到存檔的建議，找不到的回 404", async ({ request }) => {
  const list = await request.get("/api/threads/suggestions");
  // 只比對一不一樣：失敗時不把真的草稿印出來
  const same = JSON.stringify(await list.json()) === JSON.stringify(await suggestionFiles.recent());
  expect(same).toBe(true);

  const missing = await request.patch("/api/threads/suggestions/no-such-suggestion", {
    data: { status: "done" },
  });
  expect(missing.status()).toBe(404);
  // 有真的去翻存檔，不是路由本身找不到
  expect((await missing.json()).error).toContain("已經換掉了");
});
