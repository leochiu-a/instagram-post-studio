import { growthFiles } from "../src/lib/threads/growth-files";
import { parseJsonFile } from "../src/lib/threads/json-file";

/** pnpm threads-experiment <experiment.json>：開始一個新的實驗 */
async function main() {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error("用法：pnpm threads-experiment <experiment.json>");
  const { question, startsOn, days } = await growthFiles.addExperiment(await parseJsonFile(path));
  console.log(`「${question}」從 ${startsOn} 開始，跑 ${days} 天`);
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
