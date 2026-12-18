// 把一篇貼文發到 Instagram：pnpm publish-ig <slug>
// 只輸出圖片與預覽、不發布：pnpm publish-ig <slug> --dry-run
// 定時發布：pnpm publish-ig <slug> --at 18:00（或 --at "2026-12-19 18:00"），
//   現在先看預覽、輸入 y，終端機開著等到時間才上傳。等待時擋住 Mac 閒置休眠，但蓋上螢幕還是會睡
//
// caption 與第一則留言寫在 content/posts/<slug>.md 的 frontmatter（caption、comment）。
// 圖片輸出到 renders/instagram/<slug>/，看過、輸入 y 之後才會上傳與發布。
// 要先開著 dev server；金鑰放 .env.local，欄位看 .env.example。
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { INSTAGRAM_API } from "../src/lib/instagram/graph";
import { publishPost } from "../src/lib/instagram/publish";
import { postFiles } from "../src/lib/post-files";
import { confirm } from "./confirm";
import { renderSlides } from "./render-slides";
import { AT_USAGE as parseAtUsage, parseAt } from "../src/lib/schedule";

const STUDIO_URL = "http://localhost:3210";
const USAGE =
  "用法：pnpm publish-ig <slug> [--dry-run | --at 18:00]，例如 pnpm publish-ig nextjs-裡面可以寫-go-了";

async function render(slug: string): Promise<Buffer[]> {
  await fetch(STUDIO_URL).catch(() => {
    throw new Error("連不到 localhost:3210，先開 dev server：pnpm dev -p 3210");
  });
  const images = await renderSlides(slug, STUDIO_URL);
  const outDir = path.resolve("renders/instagram", slug);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  for (const [index, image] of images.entries()) {
    await writeFile(path.join(outDir, `${String(index + 1).padStart(2, "0")}.jpg`), image);
  }
  console.log(`${images.length} 張 JPEG → ${path.relative(process.cwd(), outDir)}/`);
  return images;
}

/** 參數錯了就印出原因並結束，不輸出圖片 */
function parseCommand(): { slug: string; dryRun: boolean; at: Date | undefined } {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { "dry-run": { type: "boolean", default: false }, at: { type: "string" } },
    });
    if (positionals.length !== 1) throw new Error(USAGE);
    if (values.at !== undefined && values["dry-run"]) {
      throw new Error("--at 不能跟 --dry-run 一起用");
    }
    return {
      slug: positionals[0],
      dryRun: values["dry-run"],
      at: values.at === undefined ? undefined : parseAt(values.at),
    };
  } catch (error) {
    // --at 後面沒給值時 parseArgs 的訊息看不出要怎麼寫，換成 --at 的用法
    const message = (error as Error).message;
    console.error(`✗ ${message.includes("'--at <value>'") ? parseAtUsage : message}`);
    process.exit(1);
  }
}

const { slug, dryRun, at } = parseCommand();
// 等待時擋住閒置休眠；-w 讓它跟著這個程式一起結束
if (at && process.platform === "darwin") {
  spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" })
    // 沒有 caffeinate 只是可能休眠，不影響發布
    .on("error", () => console.log("⚠ 沒辦法擋住休眠，等待期間別讓 Mac 睡著"))
    .unref();
}

// 上傳途中按 Ctrl+C 也要先刪掉 R2 上的圖再結束，不能直接被砍掉
const interrupt = new AbortController();
process.on("SIGINT", () => interrupt.abort(new Error("已中斷")));

publishPost({
  slug,
  files: postFiles,
  envFile: path.resolve(".env.local"),
  dryRun,
  render: () => render(slug),
  confirm: (account) => confirm(`發布到 ${account}？輸入 y 確認：`, process.stdin, process.stdout),
  log: console.log,
  signal: interrupt.signal,
  apiUrl: INSTAGRAM_API,
  pollMs: 5_000,
  at,
}).catch((error: Error) => {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
});
