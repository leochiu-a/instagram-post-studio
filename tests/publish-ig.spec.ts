import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test as base } from "./posts";
import { startFakeInstagram } from "./fake-instagram";
import { publishPost, type PublishOptions } from "../src/lib/instagram/publish";
import { createPostFiles } from "../src/lib/post-files";

const TOKEN = "IGAA-secret-token";
const CAPTION = "第一段\n\n#nextjs #golang";
const files = createPostFiles(process.cwd());

type Publish = (options?: Partial<PublishOptions>) => Promise<{ output: string; error: string }>;

const test = base.extend<{
  ig: Awaited<ReturnType<typeof startFakeInstagram>>;
  slug: string;
  publish: Publish;
}>({
  // oxlint-disable-next-line no-empty-pattern -- 同 posts.ts：Playwright 靠解構決定依賴
  ig: async ({}, use) => {
    const ig = await startFakeInstagram();
    await use(ig);
    await ig.close();
  },
  slug: async ({ app }, use) => {
    const { id } = await app.seed();
    await files.updateMeta(id, { caption: CAPTION, comment: "連結：https://example.com" });
    await use(id);
  },
  publish: async ({ ig, slug }, use, testInfo) => {
    const envFile = testInfo.outputPath(".env.local");
    await writeFile(
      envFile,
      [
        `INSTAGRAM_ACCESS_TOKEN=${TOKEN}`,
        `R2_ENDPOINT=${ig.url}/r2`,
        "R2_BUCKET=ig",
        "R2_ACCESS_KEY_ID=key",
        "R2_SECRET_ACCESS_KEY=r2-secret",
        `R2_PUBLIC_URL=${ig.url}/r2/ig`,
      ].join("\n"),
    );
    await use(async (options) => {
      const lines: string[] = [];
      let error = "";
      await publishPost({
        slug,
        files,
        envFile,
        dryRun: false,
        render: async () => [Buffer.from("one"), Buffer.from("two"), Buffer.from("three")],
        confirm: async () => true,
        log: (line) => lines.push(line),
        signal: new AbortController().signal,
        apiUrl: ig.url,
        pollMs: 1,
        ...options,
      }).catch((reason: Error) => (error = reason.message));
      return { output: lines.join("\n"), error };
    });
  },
});

const postPath = (slug: string) => join(process.cwd(), "content/posts", `${slug}.md`);
const metaOf = async (slug: string) => (await files.read(slug)).meta;

test("照順序建立輪播、發布、補留言，最後清掉暫存圖", async ({ ig, slug, publish }) => {
  const { output, error } = await publish();
  expect(error).toBe("");

  const containers = ig.posts("/178/media");
  expect(containers).toHaveLength(4);
  for (const [index, { body }] of containers.slice(0, 3).entries()) {
    expect(body.is_carousel_item).toBe(true);
    expect(body.image_url).toMatch(new RegExp(`/0${index + 1}\\.jpg$`));
  }
  expect(containers[3].body).toEqual({
    media_type: "CAROUSEL",
    children: "id-1,id-2,id-3",
    caption: CAPTION,
  });
  expect(ig.posts("/media_publish").map((call) => call.body)).toEqual([{ creation_id: "id-4" }]);
  expect(ig.posts("/id-5/comments").map((call) => call.body)).toEqual([
    { message: "連結：https://example.com" },
  ]);

  expect(output).toContain("https://www.instagram.com/p/fake/");
  const meta = await metaOf(slug);
  expect(meta.instagram).toBe("https://www.instagram.com/p/fake/");
  expect(Math.abs(Date.now() - Date.parse(meta.published))).toBeLessThan(60_000);
  expect(ig.calls.filter((call) => call.method === "PUT")).toHaveLength(3);
  expect(ig.fetched.map(String)).toEqual(["one", "two", "three"]);
  // 發布之前不能先刪，發布之後要刪乾淨
  expect(ig.storedAtPublish()).toBe(3);
  expect(ig.stored.size).toBe(0);
});

test("標了 aiGenerated 的貼文，只在輪播本身帶 AI 標示", async ({ ig, slug, publish }) => {
  await files.updateMeta(slug, { aiGenerated: true });
  const { output, error } = await publish();
  expect(error).toBe("");
  expect(output).toContain("AI 生成");
  // 子圖帶這個參數 Instagram 會直接回錯
  expect(ig.posts("/178/media").map((call) => call.body.is_ai_generated)).toEqual([
    undefined,
    undefined,
    undefined,
    true,
  ]);
});

for (const usernames of [[], ["leo.web.dev", "another"]]) {
  test(`token 能用的帳號有 ${usernames.length} 個：分不出要發哪個就停下來`, async ({
    ig,
    publish,
  }) => {
    ig.state.usernames = usernames;
    const { error } = await publish();
    expect(error).toContain("剛好一個 Instagram 帳號");
    expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
  });
}

test("圖片還在處理時會等，處理完才發布", async ({ ig, publish }) => {
  ig.state.pendingPolls = 3;
  const { error } = await publish();
  expect(error).toBe("");
  // 3 次還在處理，加上 3 張圖與輪播各一次處理完
  expect(
    ig.calls.filter((call) => call.method === "GET" && /\/id-\d$/.test(call.path)),
  ).toHaveLength(3 + 4 + 1);
  expect(ig.posts("/media_publish")).toHaveLength(1);
});

test("暫存圖刪不掉時，列出來請使用者手動刪", async ({ ig, publish }) => {
  ig.failures.set("DELETE /02.jpg", { status: 500, message: "boom" });
  const { output, error } = await publish();
  expect(error).toBe("");
  expect(output).toMatch(/手動刪除：\S+\/02\.jpg$/);
});

test("dry-run 不需要 .env.local，也不連出去", async ({ ig, publish }) => {
  const { output, error } = await publish({ dryRun: true, envFile: "/不存在/.env.local" });
  expect(error).toBe("");
  expect(output).toContain(CAPTION);
  expect(output).toContain("連結：https://example.com");
  expect(ig.calls).toEqual([]);
});

test("沒有確認就什麼都不上傳", async ({ ig, slug, publish }) => {
  const accounts: string[] = [];
  await publish({
    confirm: async (account) => {
      accounts.push(account);
      return false;
    },
  });
  // 確認前看得到會發到哪個帳號
  expect(accounts).toEqual(["@leo.web.dev"]);
  expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
  expect((await metaOf(slug)).instagram).toBe("");
});

const image = Buffer.from("jpeg");
const invalid: { name: string; meta?: { caption: string }; images?: Buffer[]; message: string }[] =
  [
    { name: "只有 1 張圖", images: [image], message: "2～20 張" },
    { name: "21 張圖", images: Array.from({ length: 21 }, () => image), message: "2～20 張" },
    { name: "圖超過 8 MB", images: [image, Buffer.alloc(8 * 1024 * 1024 + 1)], message: "8 MB" },
    { name: "caption 2201 字", meta: { caption: "字".repeat(2201) }, message: "2,200 字" },
    {
      name: "31 個 hashtag",
      meta: { caption: Array.from({ length: 31 }, (_, i) => `#標籤${i}`).join(" ") },
      message: "30 個 hashtag",
    },
    {
      name: "標記 21 個帳號",
      meta: { caption: Array.from({ length: 21 }, (_, i) => `@user${i}`).join(" ") },
      message: "上限是 20 個",
    },
  ];
for (const { name, meta, images, message } of invalid) {
  test(`不合格就停下：${name}`, async ({ ig, slug, publish }) => {
    if (meta) await files.updateMeta(slug, meta);
    const { error } = await publish(images && { render: async () => images });
    expect(error).toContain(message);
    expect(ig.calls).toEqual([]);
  });
}

test("2 張圖可以發", async ({ ig, publish }) => {
  const { error } = await publish({ render: async () => [image, image] });
  expect(error).toBe("");
  expect(ig.posts("/media_publish")).toHaveLength(1);
});

test("剛好在上限內可以發", async ({ ig, slug, publish }) => {
  const tags = Array.from({ length: 30 }, (_, i) => `#t${i}`).join(" ");
  await files.updateMeta(slug, { caption: tags.padEnd(2200, "字") });
  const { error } = await publish({ render: async () => Array.from({ length: 20 }, () => image) });
  expect(error).toBe("");
  expect(ig.posts("/media_publish")).toHaveLength(1);
});

test("token 失效時不上傳，錯誤訊息裡沒有 token", async ({ ig, publish }) => {
  ig.failures.set("/me/assigned_instagram_accounts", {
    status: 400,
    message: `Invalid token ${TOKEN}`,
  });
  const { output, error } = await publish();
  expect(error).toContain("Invalid token");
  expect(output + error).not.toContain(TOKEN);
  expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
});

test("token 只認 .env.local，不看 shell 的環境變數", async ({ ig, publish }) => {
  process.env.INSTAGRAM_ACCESS_TOKEN = "from-shell";
  try {
    await publish();
  } finally {
    delete process.env.INSTAGRAM_ACCESS_TOKEN;
  }
  const auths = ig.calls.filter((call) => call.path.startsWith("/v")).map((call) => call.auth);
  expect(new Set(auths)).toEqual(new Set([`Bearer ${TOKEN}`]));
});

test("token 只在 shell 裡、檔案沒寫，就當作沒有", async ({ ig, publish }, testInfo) => {
  const envFile = testInfo.outputPath("empty.env");
  await writeFile(envFile, "");
  process.env.INSTAGRAM_ACCESS_TOKEN = "from-shell";
  try {
    expect((await publish({ envFile })).error).toContain("少了 INSTAGRAM_ACCESS_TOKEN");
  } finally {
    delete process.env.INSTAGRAM_ACCESS_TOKEN;
  }
  expect(ig.calls).toEqual([]);
});

test("發過的貼文再跑一次會擋下來", async ({ ig, publish }) => {
  await publish();
  const before = ig.calls.length;
  const { error } = await publish();
  expect(error).toContain("已經發布過");
  expect(ig.calls).toHaveLength(before);
});

test("在 studio 手動填了發布時間的貼文也會擋下來", async ({ ig, slug, publish }) => {
  await files.updateMeta(slug, { published: "2026-12-01T04:00:00.000Z" });
  expect((await publish()).error).toContain("已經發布過");
  expect(ig.calls).toEqual([]);
});

test("留言失敗只提醒，貼文照樣記成已發布", async ({ ig, slug, publish }) => {
  ig.failures.set("/comments", { status: 403, message: "no permission" });
  const { output, error } = await publish();
  expect(error).toBe("");
  expect(output).toContain("手動補");
  expect(ig.posts("/media_publish")).toHaveLength(1);
  expect((await metaOf(slug)).instagram).toBe("https://www.instagram.com/p/fake/");
  expect(ig.stored.size).toBe(0);
});

test("發布後拿不到網址，也要記成已發布", async ({ ig, slug, publish }) => {
  ig.failures.set("/id-5", { status: 500, message: "boom" });
  const { error } = await publish();
  expect(error).toBe("");
  expect((await metaOf(slug)).instagram).toBe("media:id-5");
  expect((await publish()).error).toContain("已經發布過");
});

test("發布請求本身失敗時，提醒先去 IG 確認再重跑", async ({ ig, slug, publish }) => {
  ig.failures.set("/media_publish", { status: 500, message: "boom" });
  const { error } = await publish();
  expect(error).toContain("先到 Instagram 確認");
  expect(ig.stored.size).toBe(0);

  // 說不準有沒有發出去，所以重跑要被擋下來，不能再發一次
  expect((await metaOf(slug)).instagram).toBe("pending:id-4");
  ig.failures.clear();
  expect((await publish()).error).toContain("先到 Instagram 確認");
  expect(ig.posts("/media_publish")).toHaveLength(1);
});

test("Instagram 明確拒絕發布時，修好就能直接重跑", async ({ ig, slug, publish }) => {
  ig.failures.set("/media_publish", { status: 400, message: "rejected" });
  expect((await publish()).error).toContain("rejected");
  expect((await metaOf(slug)).instagram).toBe("");
  ig.failures.clear();
  expect((await publish()).error).toBe("");
});

test("處理圖片時按 Ctrl+C：不發布，暫存圖照樣清掉", async ({ ig, slug, publish }) => {
  ig.state.pendingPolls = Number.POSITIVE_INFINITY;
  const interrupt = new AbortController();
  const running = publish({ signal: interrupt.signal, pollMs: 20 });
  await expect.poll(() => ig.calls.some((call) => call.path.endsWith("/id-1"))).toBe(true);
  interrupt.abort();
  expect((await running).error).not.toBe("");
  expect(ig.posts("/media_publish")).toEqual([]);
  expect((await metaOf(slug)).instagram).toBe("");
  expect(ig.stored.size).toBe(0);
});

test("token 貼上時夾到換行，錯誤訊息也不會印出來", async ({ ig, publish }, testInfo) => {
  const envFile = testInfo.outputPath("broken.env");
  const rest = ["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"];
  await writeFile(
    envFile,
    [
      `INSTAGRAM_ACCESS_TOKEN="${TOKEN}\nSECOND"`,
      ...[...rest, "R2_PUBLIC_URL"].map((key) => `${key}=x`),
    ].join("\n"),
  );
  const { output, error } = await publish({ envFile });
  expect(error).toContain("INSTAGRAM_ACCESS_TOKEN");
  expect(output + error).not.toContain(TOKEN);
  expect(ig.calls).toEqual([]);
});

test("圖片處理失敗就不發布，暫存圖照樣清掉", async ({ ig, publish }) => {
  ig.state.status = "ERROR";
  const { error } = await publish();
  expect(error).toContain("ERROR");
  expect(ig.posts("/media_publish")).toEqual([]);
  expect(ig.stored.size).toBe(0);
});

/** 例如 2026-12-18 18:05 */
const shown = (at: Date) =>
  `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")} ` +
  `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;

test("指定時間：先確認、印出時間，等到時間才上傳與發布", async ({ ig, slug, publish }) => {
  const at = new Date(Date.now() + 800);
  const lines: string[] = [];
  let waitingWhenAsked = true;
  const { error } = await publish({
    at,
    log: (line) => lines.push(line),
    confirm: async () => {
      waitingWhenAsked = lines.some((line) => line.includes("將在"));
      return true;
    },
  });
  expect(error).toBe("");
  expect(waitingWhenAsked).toBe(false);
  expect(lines.join("\n")).toContain(`將在 ${shown(at)} 發布`);
  const firstUpload = ig.calls.find((call) => call.method === "PUT");
  expect(firstUpload!.receivedAt).toBeGreaterThanOrEqual(at.getTime());
  expect((await metaOf(slug)).instagram).toBe("https://www.instagram.com/p/fake/");
});

test("輸入 y 的時候已經超過指定時間：不發布", async ({ ig, publish }) => {
  const at = new Date(Date.now() + 100);
  const { error } = await publish({
    at,
    confirm: async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return true;
    },
  });
  expect(error).toContain("已經超過指定的時間");
  expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
});

/** 跑起來後等到它印出「將在…發布」，也就是已經在等了 */
function startWaiting(publish: Publish, options: Partial<PublishOptions>) {
  const lines: string[] = [];
  const running = publish({ ...options, log: (line) => lines.push(line) });
  return { running, waiting: () => expect.poll(() => lines.join("\n")).toContain("將在") };
}

test("等待中按 Ctrl+C：取消，什麼都沒上傳，檔案不變", async ({ ig, slug, publish }) => {
  const before = await readFile(postPath(slug), "utf8");
  const interrupt = new AbortController();
  const { running, waiting } = startWaiting(publish, {
    at: new Date(Date.now() + 60_000),
    signal: interrupt.signal,
  });
  await waiting();
  interrupt.abort(new Error("已中斷"));
  expect((await running).error).toContain("已中斷");
  expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
  expect(await readFile(postPath(slug), "utf8")).toBe(before);
});

test("等待期間清單看得到排了什麼時候，取消就換回原本填的", async ({ slug, publish }) => {
  const planned = "2027-03-03T10:00:00.000Z";
  await files.updateMeta(slug, { scheduled: planned });
  const at = new Date(Date.now() + 60_000);
  const interrupt = new AbortController();
  const { running, waiting } = startWaiting(publish, { at, signal: interrupt.signal });
  await waiting();
  expect((await metaOf(slug)).scheduled).toBe(at.toISOString());
  interrupt.abort(new Error("已中斷"));
  await running;
  expect((await metaOf(slug)).scheduled).toBe(planned);
});

test("等待期間已經用別的方式發過，時間到就停下不重發", async ({ ig, slug, publish }) => {
  const { running, waiting } = startWaiting(publish, { at: new Date(Date.now() + 1_000) });
  await waiting();
  await files.updateMeta(slug, { instagram: "https://www.instagram.com/p/other/" });
  expect((await running).error).toContain("已經發布過");
  expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
});

test("等待期間改了 caption：不用沒看過的內容發布", async ({ ig, slug, publish }) => {
  const { running, waiting } = startWaiting(publish, { at: new Date(Date.now() + 1_000) });
  await waiting();
  await files.updateMeta(slug, { caption: "偷偷改掉的 caption" });
  expect((await running).error).toContain("改過");
  expect(ig.calls.filter((call) => call.method !== "GET")).toEqual([]);
});
