import { growthFiles } from "../src/lib/threads/growth-files";
import { parseJsonFile } from "../src/lib/threads/json-file";

/** pnpm threads-followers <followers.json>：併進每天的總追蹤數 */
async function main() {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error("用法：pnpm threads-followers <followers.json>");
  const rows: unknown = await parseJsonFile(path);
  if (!Array.isArray(rows) || rows.length === 0) throw new Error(`${path} 要是一個 JSON 陣列`);
  const saved = await growthFiles.addFollowers(rows);
  const last = saved[saved.length - 1];
  console.log(`共 ${saved.length} 天，${last.date} 有 ${last.followers} 位追蹤者`);
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
