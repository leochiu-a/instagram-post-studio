import { type Page } from "@playwright/test";
import { expect, test } from "./posts";
import type { Suggestion } from "../src/lib/threads/types";
import { clipboard, openThreads } from "./threads-mocks";

const reply = (id: string, text: string, extra: Partial<Suggestion> = {}): Suggestion => ({
  id,
  replyTo: { url: `https://www.threads.com/@${id}/post/${id}`, text },
  note: `${id} 值得回的原因`,
  draft: `回 ${id} 的草稿`,
  status: "open",
  ...extra,
});
const ASKING = reply("asking", "AI 怎麼做遊戲？");
const MAKING = reply("making", "我也做了一個小遊戲");
const COMMENT = reply("comment", "落地會鑽進沙裡嗎", {
  replyTo: {
    url: "https://www.threads.com/@comment/post/comment",
    text: "落地會鑽進沙裡嗎",
    onMyPost: true,
  },
});
const POST: Suggestion = { id: "making-of", draft: "沙蟲是這樣做的", status: "open" };
const ALL = [ASKING, COMMENT, MAKING, POST];

const row = (page: Page, name: string) => page.getByRole("button", { name });

test("回文分成別人的貼文和自己的留言，全部列出來讓人挑", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL);

  const others = page.getByRole("region", { name: "別人的貼文" }).getByRole("listitem");
  await expect(others).toHaveCount(2);
  await expect(others.first()).toContainText("@asking");
  await expect(others.first()).toContainText("AI 怎麼做遊戲？");
  await expect(others.first()).toContainText("asking 值得回的原因");
  await expect(page.getByRole("region", { name: "你貼文底下的留言" })).toContainText(
    "落地會鑽進沙裡嗎",
  );
  // 沒選之前不攤開草稿；要發的貼文不在這一頁
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByText("沙蟲是這樣做的")).toHaveCount(0);
});

test("可以先挑後面的，一次只攤開一則", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL);
  await row(page, "我也做了一個小遊戲").click();
  await expect(page.getByRole("textbox", { name: "回覆草稿" })).toHaveValue("回 making 的草稿");

  await row(page, "AI 怎麼做遊戲？").click();
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await expect(page.getByRole("textbox")).toHaveValue("回 asking 的草稿");

  await row(page, "AI 怎麼做遊戲？").click();
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("複製並打開：帶走改過的草稿、打開原文，那則從清單消失", async ({ page }) => {
  const changes = await openThreads(page, "/threads/replies", ALL);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("我改過的句子");

  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "複製並打開" }).click();
  await expect(await popup).toHaveURL("https://www.threads.com/@asking/post/asking");

  await expect(row(page, "AI 怎麼做遊戲？")).toHaveCount(0);
  await expect(row(page, "我也做了一個小遊戲")).toBeVisible();
  expect(changes.at(-1)).toEqual(["asking", { status: "done", draft: "我改過的句子" }]);
  expect(await clipboard(page)).toBe("我改過的句子");
});

test("跳過會消失、不複製也不打開，按復原就回來", async ({ page }) => {
  const unfinished = { ...ASKING, draft: "【待補：哪裡】" };
  const changes = await openThreads(page, "/threads/replies", [unfinished, MAKING]);
  await page.evaluate(() => navigator.clipboard.writeText("原本的"));
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("button", { name: "跳過" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toHaveCount(0);
  expect(page.context().pages()).toHaveLength(1);
  expect(await clipboard(page)).toBe("原本的");

  await page.getByRole("button", { name: "復原" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toBeVisible();
  expect(changes).toEqual([
    ["asking", { status: "skipped" }],
    ["asking", { status: "open" }],
  ]);
});

test("改到一半去看別則，回來還是改過的樣子，也存起來了", async ({ page }) => {
  const changes = await openThreads(page, "/threads/replies", ALL);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  await row(page, "我也做了一個小遊戲").click();
  await row(page, "AI 怎麼做遊戲？").click();

  await expect(page.getByRole("textbox")).toHaveValue("改到一半");
  expect(changes).toEqual([["asking", { draft: "改到一半" }]]);
});

for (const [name, options] of [
  ["存得很慢", { delay: 1500 }],
  ["存不進去", { failWith: "存不進去" }],
] as const) {
  test(`${name}的時候切走再回來，改到一半的還在`, async ({ page }) => {
    const changes = await openThreads(page, "/threads/replies", ALL, options);
    await row(page, "AI 怎麼做遊戲？").click();
    await page.getByRole("textbox").fill("改到一半");
    await row(page, "我也做了一個小遊戲").click();
    await row(page, "AI 怎麼做遊戲？").click();

    await expect(page.getByRole("textbox")).toHaveValue("改到一半");
    await row(page, "我也做了一個小遊戲").click();
    expect(changes).toEqual([["asking", { draft: "改到一半" }]]);
  });
}

test("存不進去可以再試一次", async ({ page }) => {
  const changes = await openThreads(page, "/threads/replies", ALL, { failWith: "存不進去" });
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  await page.getByRole("button", { name: "再試一次" }).click();

  const edit = ["asking", { draft: "改到一半" }];
  await expect.poll(() => changes).toEqual([edit, edit]);
});

test("存不進去之後又改了，存進去的是新的，舊的提示也收掉", async ({ page }) => {
  const options: { failWith?: string } = { failWith: "存不進去" };
  const changes = await openThreads(page, "/threads/replies", ALL, options);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("第一次改");
  await expect(page.getByRole("button", { name: "再試一次" })).toBeVisible();

  options.failWith = undefined;
  await page.getByRole("textbox").fill("第二次改");
  await expect.poll(() => changes.at(-1)).toEqual(["asking", { draft: "第二次改" }]);
  // 提示自己也會消失，馬上不見才是真的收掉
  await expect(page.getByRole("button", { name: "再試一次" })).toHaveCount(0, { timeout: 1000 });
});

test("沒存到的草稿，切到 Instagram 再回來還在", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL, { failWith: "存不進去" });
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  await expect(page.getByText("存不進去")).toBeVisible();

  const menu = page.getByRole("navigation", { name: "主選單" });
  await menu.getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL("/reels");
  await menu.getByRole("link", { name: "回文" }).click();
  await row(page, "AI 怎麼做遊戲？").click();
  await expect(page.getByRole("textbox")).toHaveValue("改到一半");
});

test("沒存到的草稿，打開貼文編輯器再回來還在", async ({ page, app }) => {
  const post = await app.seed();
  await openThreads(page, "/threads/replies", ALL, { failWith: "存不進去" });
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  await expect(page.getByText("存不進去")).toBeVisible();

  const menu = page.getByRole("navigation", { name: "主選單" });
  await menu.getByRole("link", { name: "貼文", exact: true }).click();
  await page.getByRole("link", { name: new RegExp(post.title) }).click();
  await expect(page).toHaveURL(/\/post\//);
  await page.goBack();
  await menu.getByRole("link", { name: "回文" }).click();
  await row(page, "AI 怎麼做遊戲？").click();
  await expect(page.getByRole("textbox")).toHaveValue("改到一半");
});

/** 清單 API 從現在起回這一批 */
const serve = (page: Page, suggestions: Suggestion[], delay = 0) =>
  page.route("**/api/threads/suggestions", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({ json: suggestions });
  });

async function leaveAndReturn(page: Page) {
  const menu = page.getByRole("navigation", { name: "主選單" });
  await menu.getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL("/reels");
  await menu.getByRole("link", { name: "回文" }).click();
}

test("人在別頁的時候放了新的一批，切回來就看得到，沒存到的草稿也還在", async ({ page }) => {
  await openThreads(page, "/threads/replies", [ASKING, MAKING], { failWith: "存不進去" });
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  await expect(page.getByText("存不進去")).toBeVisible();

  // 沒存到，所以指令不知道有人在改，舊的兩則都換掉了
  await serve(page, [reply("fresh", "新的一則")]);
  await leaveAndReturn(page);
  await expect(row(page, "新的一則")).toBeVisible();
  await expect(row(page, "我也做了一個小遊戲")).toHaveCount(0);
  await row(page, "AI 怎麼做遊戲？").click();
  await expect(page.getByRole("textbox")).toHaveValue("改到一半");
});

test("重新讀的時候剛好存了草稿，不會被讀到的舊內容蓋掉", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL);
  await expect(row(page, "AI 怎麼做遊戲？")).toBeVisible();
  let reads = 0;
  await page.route("**/api/threads/suggestions", async (route) => {
    reads += 1;
    if (reads > 1) return route.fallback();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return route.fulfill({ json: ALL });
  });
  await leaveAndReturn(page);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("剛存好的");
  await page.waitForResponse((response) => response.request().method() === "PATCH");
  await expect.poll(() => reads).toBeGreaterThan(1);
  await row(page, "我也做了一個小遊戲").click();
  await row(page, "AI 怎麼做遊戲？").click();
  await expect(page.getByRole("textbox")).toHaveValue("剛存好的");
});

for (const [name, first, second, retry] of [
  // 新的已經存好了，舊的才失敗：沒有東西要重試，再送一次反而會蓋掉新的
  ["舊的那次比較慢又失敗，不會叫人重試", { failWith: "存不進去", delay: 1500 }, {}, 0],
  ["舊的那次比較慢但成功，新的失敗提示還在", { delay: 1500 }, { failWith: "存不進去" }, 1],
] as const) {
  test(name, async ({ page }) => {
    const options: { failWith?: string; delay?: number } = { ...first };
    const changes = await openThreads(page, "/threads/replies", ALL, options);
    await row(page, "AI 怎麼做遊戲？").click();
    const firstDone = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.request().postDataJSON().draft === "第一次改",
    );
    await page.getByRole("textbox").fill("第一次改");
    await expect.poll(() => changes).toHaveLength(1);

    delete options.failWith;
    delete options.delay;
    Object.assign(options, second);
    await page.getByRole("textbox").fill("第二次改");
    await expect.poll(() => changes).toHaveLength(2);
    await firstDone;
    // 等畫面處理完那個回應
    await page.waitForTimeout(500);
    expect(await page.getByRole("button", { name: "再試一次" }).count()).toBe(retry);
    await expect(page.getByRole("textbox")).toHaveValue("第二次改");
  });
}

test("上一次沒存到的草稿，跳過時一起存，復原後還在", async ({ page }) => {
  const options: { failWith?: string } = { failWith: "存不進去" };
  const changes = await openThreads(page, "/threads/replies", ALL, options);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  await expect(page.getByRole("button", { name: "再試一次" })).toBeVisible();

  options.failWith = undefined;
  await page.getByRole("button", { name: "跳過" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toHaveCount(0);
  expect(changes.at(-1)).toEqual(["asking", { draft: "改到一半", status: "skipped" }]);
});

test("複製並打開之後也能復原", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("button", { name: "複製並打開" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toHaveCount(0);
  await page.getByRole("button", { name: "復原" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toBeVisible();
});

test("讀不到清單就說原因，不說成沒有東西", async ({ page }) => {
  await page.route("**/api/threads/suggestions", (route) =>
    route.fulfill({ status: 500, json: { error: "檔案壞了" } }),
  );
  await page.goto("/threads/replies");
  await expect(page.getByText("讀取失敗")).toBeVisible();
  await expect(page.getByText("檔案壞了")).toBeVisible();
});

test("打完字馬上離開頁面，也存得到", async ({ page }) => {
  const changes = await openThreads(page, "/threads/replies", ALL);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("textbox").fill("改到一半");
  // 真的重新整理的話，離開那一刻送出的請求 Playwright 攔不到；重新整理、關分頁都會先送這個事件
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // 停手 0.6 秒也會存，要在那之前就送出才算
  await expect.poll(() => changes, { timeout: 400 }).toEqual([["asking", { draft: "改到一半" }]]);
});

test("跳過後換到別頁再回來，還是復原得了", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL);
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("button", { name: "跳過" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toHaveCount(0);

  const menu = page.getByRole("navigation", { name: "主選單" });
  await menu.getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL("/reels");
  await menu.getByRole("link", { name: "回文" }).click();
  await expect(row(page, "我也做了一個小遊戲")).toBeVisible();
  await page.getByRole("button", { name: "復原" }).click();
  await expect(row(page, "AI 怎麼做遊戲？")).toBeVisible();
});

for (const [name, draft, message] of [
  ["還有待補", "改最久的是【待補：哪裡】", "還有【待補】沒填"],
  ["只寫了待補", "【待補】", "還有【待補】沒填"],
  ["超過 500 字", "字".repeat(501), "超過 500 字"],
  ["是空的", " ", "還沒寫內容"],
] as const) {
  test(`草稿${name}就不帶走，改好才行`, async ({ page }) => {
    await openThreads(page, "/threads/replies", [{ ...ASKING, draft }]);
    await page.evaluate(() => navigator.clipboard.writeText("原本的"));
    await row(page, "AI 怎麼做遊戲？").click();
    await page.getByRole("button", { name: "複製並打開" }).click();

    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByRole("textbox")).toBeFocused();
    expect(page.context().pages()).toHaveLength(1);
    expect(await clipboard(page)).toBe("原本的");

    await page.getByRole("textbox").fill("改好了");
    await expect(page.getByText(message)).toHaveCount(0);
    await page.getByRole("button", { name: "複製並打開" }).click();
    await expect(row(page, "AI 怎麼做遊戲？")).toHaveCount(0);
  });
}

test("存不進去就留在清單裡、不打開 Threads，並說原因", async ({ page }) => {
  await openThreads(page, "/threads/replies", ALL, { failWith: "存不進去" });
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("button", { name: "複製並打開" }).click();

  await expect(page.getByText("存不進去")).toBeVisible();
  await expect(row(page, "AI 怎麼做遊戲？")).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
});

test("複製不了就不打開 Threads，也不算處理過", async ({ page }) => {
  const changes = await openThreads(page, "/threads/replies", ALL);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
  });
  await row(page, "AI 怎麼做遊戲？").click();
  await page.getByRole("button", { name: "複製並打開" }).click();

  await expect(page.getByText("沒辦法複製")).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
  expect(changes).toEqual([]);
});

test("沒有要回的時候說明怎麼開始", async ({ page }) => {
  await openThreads(page, "/threads/replies", [POST]);
  await expect(page.getByText("目前沒有要回的")).toBeVisible();
});
