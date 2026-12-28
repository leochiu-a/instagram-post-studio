import type { Page } from "@playwright/test";
import { expect, test } from "./posts";
import { SLIDES } from "./fixture";

/** 量各欄的寬度、捲動範圍，以及第一張預覽實際被畫成多大 */
const measure = () =>
  ({
    pageScrolls: document.documentElement.scrollHeight > window.innerHeight + 1,
    columns: [...document.querySelectorAll("main > *")].map((column) => column.clientWidth),
    // 面板的捲動容器是裡面那層，不是有邊框的外層
    panelScrolls: (() => {
      const box = document.querySelector("#editor-panel > div");
      return box ? box.scrollHeight > box.clientHeight + 1 : null;
    })(),
    railOverflowsX: (() => {
      const nav = document.querySelector("main > nav");
      return nav ? nav.scrollWidth > nav.clientWidth + 1 : null;
    })(),
    panelOverflowsX: (() => {
      const box = document.querySelector("#editor-panel > div");
      return box ? box.scrollWidth > box.clientWidth + 1 : null;
    })(),
    cardWidth: Math.round(document.querySelector("[data-slide-id]")!.getBoundingClientRect().width),
    cardHeight: Math.round(
      document.querySelector("[data-preview-slide]")!.getBoundingClientRect().height,
    ),
    benchBottom: Math.round(document.querySelector(".bench")!.getBoundingClientRect().bottom),
    stripTop: Math.round(
      document.querySelector('[aria-label="第 1 張縮圖"]')?.getBoundingClientRect().top ??
        Number.POSITIVE_INFINITY,
    ),
  }) as const;

/**
 * 改視窗大小之後等兩個 frame：預覽的縮放是 ResizeObserver 算的，
 * 回呼要到下一個 frame 才送到，馬上量會拿到上一個尺寸。
 */
const settle = (page: Page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

test.beforeEach(async ({ page, app }) => {
  const post = await app.seed();
  await page.goto(`/post/${post.id}`);
  await expect(page.locator(`[data-slide-id="${post.slides[0].id}"]`)).toBeVisible();
});

test("桌機版是 rail + 面板 + 吃滿剩餘空間的畫布區，頁面本身不捲動", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  const layout = await page.evaluate(measure);

  expect(layout.pageScrolls, "外殼固定高度，捲動交給各欄自己").toBe(false);
  expect(layout.columns, "rail、面板、畫布欄").toHaveLength(3);
  expect(layout.columns[0], "rail 是 84px").toBe(84);
  expect(layout.columns[1], "面板的預設寬度是 340px").toBe(340);
  expect(layout.columns[2], "剩下的全歸畫布區").toBeGreaterThan(1280 - 84 - 340 - 20);

  // rail 是寫死寬度的，標籤長度不能把它撐破（Markdown 這個字就差點做到）
  expect(layout.railOverflowsX, "rail 的標籤不能溢出").toBe(false);
});

test("拖分隔線改面板寬度，重新整理後還記得", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await settle(page);
  const before = await page.evaluate(measure);

  const resizer = page.getByRole("separator", { name: "調整面板寬度" });
  const box = (await resizer.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await settle(page);

  const wider = await page.evaluate(measure);
  expect(wider.columns[1], "面板跟著指標變寬").toBeGreaterThan(before.columns[1] + 80);
  expect(wider.columns[2], "畫布區讓出等量的空間").toBeLessThan(before.columns[2]);

  // 只能用滑鼠拖的分隔線對鍵盤使用者等於不存在
  await resizer.focus();
  await page.keyboard.press("ArrowLeft");
  await settle(page);
  expect((await page.evaluate(measure)).columns[1]).toBe(wider.columns[1] - 16);

  // 寬度記在 localStorage，重新整理後還在
  const kept = (await page.evaluate(measure)).columns[1];
  await page.reload();
  await expect(page.locator("[data-slide-id]").first()).toBeVisible();
  await settle(page);
  expect((await page.evaluate(measure)).columns[1]).toBe(kept);
});

test("頁面列一直開著，而且是讓出高度不是蓋在畫布上", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await settle(page);

  // 沒有任何展開動作，一進來就該看得到
  await expect(page.getByLabel("第 3 張縮圖")).toBeVisible();
  await expect(page.getByRole("button", { name: /^收合|展開/ })).toHaveCount(0);

  const layout = await page.evaluate(measure);
  expect(layout.benchBottom, "頁面列是讓出來的，不是蓋上去的").toBeLessThanOrEqual(layout.stripTop);

  // 縮圖是同一個 SlideCard 再畫一次。匯出靠 data-slide-id 找節點、而
  // querySelector 只會拿第一個 —— 縮圖沒標 decorative 的話就會匯出到那張 52px 的。
  expect(await page.locator("[data-slide-id]").count(), "一張只能有一個匯出節點").toBe(
    SLIDES.length,
  );
});

test("預覽同時吃畫布區的寬與高", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await settle(page);
  const short = await page.evaluate(measure);

  // 高度才是瓶頸的時候，拉寬不該讓畫布長出視窗外
  await page.setViewportSize({ width: 1600, height: 820 });
  await settle(page);
  expect((await page.evaluate(measure)).cardWidth).toBe(short.cardWidth);

  // 拉高視窗，畫布才跟著長大
  await page.setViewportSize({ width: 1600, height: 1200 });
  await settle(page);
  expect((await page.evaluate(measure)).cardWidth).toBeGreaterThan(short.cardWidth);
});

test("切到逐頁也不會把整頁撐長", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.getByRole("button", { name: "逐頁" }).click();
  await expect(page.getByLabel("封面大標")).toBeVisible();

  const layout = await page.evaluate(measure);

  // ImagePicker 裡那個 sr-only 的 file input 是 position: absolute，
  // 少了定位祖先就會逃出左欄的捲動容器、把 document 撐到兩倍高
  expect(layout.pageScrolls, "逐頁的欄位再多，也是面板自己捲").toBe(false);
  expect(layout.panelScrolls, "五頁的欄位一定超過一個視窗高").toBe(true);

  /*
    Item 底層是 flex-wrap，而我們把它改成 flex-col —— column 方向的「換行」
    是往右邊「換一欄」。面板是 flex-1 + min-h-0 的高度受限容器，卡片一被壓扁
    就會把欄位整排推到面板外面，而且是靜靜地被裁掉，不會有任何錯誤。
  */
  expect(layout.panelOverflowsX, "逐頁的欄位不能溢出面板寬度").toBe(false);
});

test("內文欄位長出內容的高度，不出現自己的捲軸", async ({ page }) => {
  await page.getByRole("button", { name: "逐頁" }).click();

  const body = page.getByLabel("內文").first();
  await body.fill(Array.from({ length: 20 }, (_, i) => `第 ${i + 1} 行`).join("\n"));

  const fits = await body.evaluate(
    (node: HTMLTextAreaElement) => node.scrollHeight <= node.clientHeight + 1,
  );
  expect(fits, "field-sizing: content 應該讓它跟著內容長高").toBe(true);
});

test("頂列讀數跟著選取改變，頁面工具列一直開著", async ({ page }) => {
  const readout = page.getByText(/1080×1350/);
  const toolbar = page.locator('[data-slot="slide-quickbar"]').first();

  // 沒選東西的時候只報整份貼文的規格；工具列不用先點就看得到（觸控沒有 hover）
  await expect(readout).toHaveText("1080×1350 · 05P");
  await expect(toolbar).toBeVisible();
  await expect(toolbar).toHaveCSS("opacity", "1");

  // 點畫布的左上角，避開可以直接改的文字
  await page
    .locator("[data-preview-slide]")
    .first()
    .click({ position: { x: 8, y: 8 } });

  // 選了才展開那一張的頁次與類型
  await expect(readout).toHaveText("01 / 05 · 封面 · 1080×1350");
});

test("點縮圖會選取那一張，並把預覽捲到它", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });

  /*
    用真的滑鼠點擊而不是 dispatchEvent —— 這一條要擋的正是「pointer 事件被
    dnd-kit 吃掉、click 根本沒發生」：縮圖整張是拖曳把手，沒設位移門檻的話
    pointerdown 當下就進入拖曳，pointerup 被 preventDefault，選取與捲動都不會發生。
  */
  await page.getByLabel("第 5 張縮圖").click();

  await expect(page.getByText(/1080×1350/)).toHaveText("05 / 05 · 結尾 CTA · 1080×1350");

  // 捲動是 smooth 的，量最終停在哪：那一張要落在畫布區的正中央
  await expect
    .poll(() =>
      page.evaluate(() => {
        const bench = document.querySelector(".bench")!.getBoundingClientRect();
        const slide = [...document.querySelectorAll("[data-preview-slide]")]
          .at(-1)!
          .getBoundingClientRect();
        return Math.round(slide.top + slide.height / 2 - (bench.top + bench.height / 2));
      }),
    )
    .toBeLessThanOrEqual(2);
});

test("點畫布上的文字可以直接改，Esc 還原", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  const card = page.locator("[data-preview-slide]").nth(1);
  const heading = SLIDES[1].kind === "content" ? SLIDES[1].heading : "";

  await card.getByRole("button", { name: heading, exact: true }).click();
  const field = card.locator("textarea");
  await expect(field, "點下去就換成輸入框，游標已經在裡面").toBeFocused();
  await expect(field).toHaveValue(heading);

  // 單行欄位按 Enter 是改好了，不是換行
  await field.fill("改過的標題");
  await field.press("Enter");
  await expect(field).toHaveCount(0);
  await expect(card).toContainText("改過的標題");
  await expect(page.locator("#editor-panel"), "改動寫回草稿").toContainText("## 改過的標題");

  await card.getByRole("button", { name: "改過的標題", exact: true }).click();
  await card.locator("textarea").fill("又改了一次");
  await card.locator("textarea").press("Escape");
  await expect(card, "Esc 還原成這次點進來之前的樣子").toContainText("改過的標題");
});

test("畫布上打的字停手後才寫回，而且會存進檔案", async ({ page, app }) => {
  const card = page.locator("[data-preview-slide]").nth(2);
  await card.locator("button.slide-text").last().click();
  const input = card.locator("textarea[data-editing]");
  await input.pressSequentially("新的字");
  await expect(input).toHaveValue(/新的字$/);

  const thumb = page.getByLabel("第 3 張縮圖", { exact: true });
  await expect(thumb, "沒有離開欄位，停手後縮圖也會跟上").toContainText("新的字");
  await expect(input, "寫回時不能打斷編輯").toBeFocused();
  await expect.poll(async () => (await app.read(app.tag))?.draft).toContain("新的字");
});

test("還沒寫回就離開，最後幾個字也不會掉", async ({ page, app }) => {
  const card = page.locator("[data-preview-slide]").nth(2);
  await card.locator("button.slide-text").last().click();
  await card.locator("textarea[data-editing]").fill("離開前的字");
  // 關分頁：同一個事件裡要先寫回、再存檔
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.goto("about:blank");
  await expect.poll(async () => (await app.read(app.tag))?.draft).toContain("離開前的字");
});

test("逐頁表單停手後才寫回；換欄位時前一欄立刻寫回", async ({ page, app }) => {
  await page.getByRole("button", { name: "逐頁" }).click();
  const heading = page.getByLabel("標題", { exact: true }).first();
  const body = page.getByLabel("內文").first();
  const card = page.locator("[data-preview-slide]").nth(1);

  await heading.fill("表單改的標題");
  await body.focus();
  await expect(card).toContainText("表單改的標題");

  await body.fill("表單改的內文");
  await expect(card, "沒有離開欄位，停手後預覽也會跟上").toContainText("表單改的內文");
  await expect(body, "寫回時不能打斷編輯").toBeFocused();

  await expect
    .poll(async () => (await app.read(app.tag))?.draft)
    .toMatch(/## 表單改的標題[^#]*表單改的內文/);
});

test("表單打到一半直接刪掉那一頁，不會把它寫回來", async ({ page, app }) => {
  await page.getByRole("button", { name: "逐頁" }).click();
  await page.getByLabel("內文").first().fill("要刪掉的內文");
  await page.getByRole("button", { name: "刪除這一頁" }).nth(1).click();
  await expect(page.locator("[data-preview-slide]")).toHaveCount(SLIDES.length - 1);
  await expect.poll(async () => (await app.read(app.tag))?.slides.length).toBe(SLIDES.length - 1);
  await expect(page.locator("main")).not.toContainText("要刪掉的內文");
});

test("窄螢幕的逐頁不開表單，頁面動作在每張上方的工具列", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "逐頁" }).click();

  await expect(page.locator("#editor-panel"), "表單疊在預覽上面就看不到正在改的那張").toBeHidden();
  const slides = page.locator("[data-preview-slide]");
  await expect(slides).toHaveCount(SLIDES.length);

  // 不用先選，工具列就在每張上方
  const bar = slides.nth(1).locator('[data-slot="slide-quickbar"]');
  await expect(bar).toBeVisible();
  const box = (await bar.boundingBox())!;
  expect(box.x, "工具列不能超出畫面").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);

  // 圖只有換圖與移除兩個動作；移除之後同一顆變成「加圖」
  await bar.getByRole("button", { name: "移除圖片" }).click();
  await expect(bar.getByRole("button", { name: "加圖" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "移除圖片" })).toHaveCount(0);

  await bar.getByRole("button", { name: "刪除這一頁" }).click();
  await expect(slides).toHaveCount(SLIDES.length - 1);
});

test("重新整理後停在原本的面板", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.getByRole("button", { name: "設定" }).click();
  await expect(page.getByLabel("帳號")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "設定" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("帳號")).toBeVisible();
});
