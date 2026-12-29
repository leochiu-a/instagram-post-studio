import { parseJsonFile } from "../src/lib/threads/json-file";
import { threadsFiles } from "../src/lib/threads/files";
import { funnel } from "../src/lib/threads/review";
import type { ThreadsPost } from "../src/lib/threads/types";

function profileRate(posts: ThreadsPost[]) {
  const { profile } = funnel(posts);
  return profile ? `${(profile.value * 100).toFixed(2)}%` : "無資料";
}

/** pnpm threads-sync <snapshot.json>：把洞察頁收來的一批成效併進 content/threads/posts.json */
async function main() {
  const [snapshot] = process.argv.slice(2);
  if (!snapshot) throw new Error("用法：pnpm threads-sync <snapshot.json>");
  const rows: unknown = await parseJsonFile(snapshot);
  if (!Array.isArray(rows)) throw new Error(`${snapshot} 要是一個 JSON 陣列`);
  const before = await threadsFiles.list();
  const posts = await threadsFiles.sync(rows);
  const views = rows.reduce(
    (total: number, row: { views?: number }) => total + (row.views ?? 0),
    0,
  );
  console.log(`更新 ${rows.length} 篇（瀏覽合計 ${views}），目前共 ${posts.length} 篇`);
  console.log(`檔案點擊率 ${profileRate(before)} → ${profileRate(posts)}`);
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
