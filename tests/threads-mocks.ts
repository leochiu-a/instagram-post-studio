import type { Page } from "@playwright/test";
import type { Growth, Suggestion } from "../src/lib/threads/types";

/**
 * 頁面吃假的 API 與假的 Threads：不讀寫真正的建議，也不連到外面。
 * 回傳頁面送出的每一次修改，順序照送出的先後。
 */
export async function openThreads(
  page: Page,
  path: string,
  suggestions: Suggestion[],
  /** 每次請求才讀，測試中途可以改 */
  options: { failWith?: string; delay?: number; growth?: Partial<Growth> } = {},
) {
  const changes: unknown[] = [];
  let saved = suggestions;
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page
    .context()
    .route("https://www.threads.com/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "Threads" }),
    );
  await page
    .context()
    .route("https://x.com/**", (route) => route.fulfill({ contentType: "text/html", body: "X" }));
  await page.route("**/api/threads/suggestions", (route) =>
    route.fulfill({ json: saved.filter(({ status, doneAt }) => status === "open" || doneAt) }),
  );
  await page.route("**/api/threads/growth", (route) =>
    route.fulfill({ json: { followers: [], experiments: [], postedAt: [], ...options.growth } }),
  );
  await page.route("**/api/threads/suggestions/*", async (route) => {
    // 送出當下的設定，之後再改只影響下一次
    const { failWith, delay = 0 } = options;
    const request = route.request();
    const id = new URL(request.url()).pathname.split("/").at(-1);
    changes.push([id, request.postDataJSON()]);
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (failWith) return route.fulfill({ status: 500, json: { error: failWith } });
    saved = saved.map((each) => {
      if (each.id !== id) return each;
      const next: Suggestion = { ...each, ...request.postDataJSON() };
      return { ...next, doneAt: next.status === "done" ? new Date().toISOString() : undefined };
    });
    return route.fulfill({ json: saved.find((each) => each.id === id) });
  });
  await page.goto(path);
  return changes;
}

export async function clipboard(page: Page) {
  await page.bringToFront();
  return page.evaluate(() => navigator.clipboard.readText());
}
