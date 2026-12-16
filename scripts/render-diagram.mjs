// 把一篇貼文的架構圖輸出成 WebP：pnpm diagram <slug> [--only id,id]
//   content/diagrams/<slug>.html 裡每個 <div class="fig" id="…"> 是一張圖
//   → public/post-images/<slug>/<id>.webp（貼文引用的檔案）
//   → renders/diagrams/<slug>/<id>.png（給人和 agent 檢查用，不進版控）
//
// 背景透明，標題顏色跟著 content/posts/<slug>.md 的 theme 換。
// 輸出前會檢查每張圖有沒有元素超出 .fig 或 .frame 的邊界、文字有沒有被擠到換行，
// 有就印出警告——這類問題在縮圖上很難看出來。
// 截圖用本機的 Google Chrome（channel: "chrome"），不需要 dev server。
import { chromium } from "@playwright/test";
import { execFile } from "node:child_process";
import { access, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";

const run = promisify(execFile);
const USAGE = "用法：pnpm diagram <slug> [--only id,id]，例如 pnpm diagram 後台-mcp-的工具太多了";
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { only: { type: "string" } },
});
const [slug] = positionals;
if (!slug) {
  console.error(USAGE);
  process.exit(1);
}
const only = values.only?.split(",").filter(Boolean) ?? null;

const htmlPath = path.resolve("content/diagrams", `${slug}.html`);
const postPath = path.resolve("content/posts", `${slug}.md`);
const imageDir = path.resolve("public/post-images", slug);
const previewDir = path.resolve("renders/diagrams", slug);

try {
  await access(htmlPath);
} catch {
  console.error(`找不到 ${path.relative(process.cwd(), htmlPath)}`);
  process.exit(1);
}
const post = await readFile(postPath, "utf8").catch(() => "");
const theme = /^theme:\s*"?(dark|light)"?/m.exec(post)?.[1] ?? "light";

await mkdir(imageDir, { recursive: true });
await mkdir(previewDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1900, height: 1200 } });
page.on("pageerror", (error) => console.error(`頁面錯誤：${error.message}`));
await page.goto(pathToFileURL(htmlPath).href);
await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
await page.evaluate(() => document.fonts.ready);

const ids = await page.$$eval(".fig[id]", (figs) => figs.map((f) => f.id));
const targets = only ? ids.filter((id) => only.includes(id)) : ids;
if (only && targets.length !== only.length) {
  console.error(`找不到這些 id：${only.filter((id) => !ids.includes(id)).join(", ")}`);
}

let warned = false;
for (const id of targets) {
  const problems = await page.$eval(
    `[id="${id}"]`,
    (fig) => {
      const out = [];
      const f = fig.getBoundingClientRect();
      const frame = fig.querySelector(".frame");
      const fr = frame && frame.getBoundingClientRect();
      for (const el of fig.querySelectorAll("*")) {
        if (el === frame) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const name = (el.textContent || el.getAttribute("class") || el.tagName).trim().slice(0, 24);
        if (r.right > f.right + 1 || r.bottom > f.bottom + 1 || r.left < f.left - 1) {
          out.push(`超出圖片邊界：${name}`);
        } else if (fr && r.top > fr.top && (r.right > fr.right - 7 || r.bottom > fr.bottom - 7)) {
          out.push(`超出 .frame：${name}`);
        }
        const s = getComputedStyle(el);
        if (s.whiteSpace === "nowrap" && el.scrollWidth > el.clientWidth + 1) {
          out.push(`文字被截斷：${name}`);
        }
      }
      return [...new Set(out)];
    },
    id,
  );
  if (problems.length) {
    warned = true;
    console.warn(`⚠ ${id}\n  ${problems.join("\n  ")}`);
  }

  const png = path.join(previewDir, `${id}.png`);
  const webp = path.join(imageDir, `${id}.webp`);
  await page.locator(`[id="${id}"]`).screenshot({ path: png, omitBackground: true });
  await run("cwebp", ["-quiet", "-q", "90", "-alpha_q", "100", png, "-o", webp]);
  console.log(`${path.relative(process.cwd(), webp)}  ← 預覽 ${path.relative(process.cwd(), png)}`);
}

await browser.close();
if (warned) process.exitCode = 2;
