import { parseJsonFile } from "../src/lib/threads/json-file";
import { peerFiles } from "../src/lib/threads/peer-files";

/** pnpm threads-peers <peers.json>：把這次看同行的結果放到 /threads/peers，換掉上一份 */
async function main() {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error("用法：pnpm threads-peers <peers.json>");
  const review = await peerFiles.save(await parseJsonFile(path));
  console.log(`放進 ${review.peers.length} 個帳號、${review.gaps.length} 條差別`);
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
