import { parseJsonFile } from "../src/lib/threads/json-file";
import { suggestionFiles } from "../src/lib/threads/suggestion-files";

/** pnpm threads-suggest <today.json>：把回文與貼文建議放到 /threads，換掉還沒處理的舊回文 */
async function main() {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error("用法：pnpm threads-suggest <today.json>");
  const rows: unknown = await parseJsonFile(path);
  if (!Array.isArray(rows)) throw new Error(`${path} 要是一個 JSON 陣列`);
  const known = await suggestionFiles.add(rows);
  console.log(`放進 ${rows.length - known.length} 則建議`);
  if (known.length > 0) console.log(`已經有了所以沒動：${known.join("、")}`);
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
