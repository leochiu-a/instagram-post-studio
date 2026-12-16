import { execFile } from "node:child_process";
import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { promisify } from "node:util";
import { expect, test } from "./posts";
import { confirm } from "../scripts/confirm";
import { createPostFiles } from "../src/lib/post-files";

const run = promisify(execFile);

for (const [answer, expected] of [
  ["y\n", true],
  ["Y\n", true],
  ["\n", false],
  ["n\n", false],
  ["yes please\n", false],
  ["", false],
] as const) {
  test(`確認時輸入 ${JSON.stringify(answer)} → ${expected ? "發布" : "不發布"}`, async () => {
    const input = new PassThrough();
    const result = confirm("發布？", input, new PassThrough());
    input.end(answer);
    expect(await result).toBe(expected);
  });
}

test("指令加 --dry-run：輸出每頁的 JPEG 與預覽，檔案不變", async ({ app }) => {
  const { id, slides } = await app.seed();
  await createPostFiles(process.cwd()).updateMeta(id, { caption: "預覽用的 caption" });
  const postPath = join(process.cwd(), "content/posts", `${id}.md`);
  const before = await readFile(postPath, "utf8");
  const outDir = join(process.cwd(), "renders/instagram", id);
  try {
    const { stdout } = await run("pnpm", ["-s", "publish-ig", id, "--dry-run"]);
    expect(stdout).toContain("預覽用的 caption");
    expect(stdout).not.toContain("輸入 y");
    expect(await readdir(outDir)).toHaveLength(slides.length);
    expect(await readFile(postPath, "utf8")).toBe(before);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
