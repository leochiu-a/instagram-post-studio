// 把一篇貼文發到 Instagram：pnpm publish-ig <slug>
// 只輸出圖片與預覽、不發布：pnpm publish-ig <slug> --dry-run
//
// caption 與第一則留言寫在 content/posts/<slug>.md 的 frontmatter（caption、comment）。
// 圖片輸出到 renders/instagram/<slug>/，看過、輸入 y 之後才會上傳與發布。
// 要先開著 dev server；金鑰放 .env.local，欄位看 .env.example。
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { INSTAGRAM_API } from "../src/lib/instagram/graph";
import { publishPost } from "../src/lib/instagram/publish";
import { postFiles } from "../src/lib/post-files";
import { confirm } from "./confirm";
import { renderSlides } from "./render-slides";

const STUDIO_URL = "http://localhost:3210";
const USAGE =
  "用法：pnpm publish-ig <slug> [--dry-run]，例如 pnpm publish-ig nextjs-裡面可以寫-go-了";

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

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { "dry-run": { type: "boolean", default: false } },
});
const [slug] = positionals;
if (!slug || positionals.length > 1) {
  console.error(USAGE);
  process.exit(1);
}

// 上傳途中按 Ctrl+C 也要先刪掉 R2 上的圖再結束，不能直接被砍掉
const interrupt = new AbortController();
process.on("SIGINT", () => interrupt.abort(new Error("已中斷")));

publishPost({
  slug,
  files: postFiles,
  envFile: path.resolve(".env.local"),
  dryRun: values["dry-run"],
  render: () => render(slug),
  confirm: (account) => confirm(`發布到 ${account}？輸入 y 確認：`, process.stdin, process.stdout),
  log: console.log,
  signal: interrupt.signal,
  apiUrl: INSTAGRAM_API,
  pollMs: 5_000,
}).catch((error: Error) => {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
});
