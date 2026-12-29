import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

/** 還沒存過就是空的 */
export async function readList<T>(path: string): Promise<T[]> {
  const source = await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "[]";
    throw error;
  });
  return JSON.parse(source) as T[];
}

/** 先寫到旁邊再換上去，同時在讀的人才不會讀到寫一半的 */
export async function writeList(path: string, items: unknown[]): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const next = `${path}.next`;
  await writeFile(next, `${JSON.stringify(items, null, 2)}\n`, "utf8");
  await rename(next, path);
}

const LOCK_RETRY = 10;
const LOCK_TIMEOUT = 5_000;

/**
 * 讀出來、改完、寫回去的期間不讓別人動這個檔案。網站和指令是兩個程式，
 * 各自排隊沒有用，所以用一個只有一方建得起來的檔案當鎖。
 */
export async function withLock<T>(path: string, work: () => Promise<T>): Promise<T> {
  const lock = `${path}.lock`;
  await mkdir(dirname(path), { recursive: true });
  const deadline = Date.now() + LOCK_TIMEOUT;
  for (;;) {
    try {
      await (await open(lock, "wx")).close();
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (Date.now() > deadline)
        throw new Error(`一直有別的程式在寫，沒有的話刪掉 ${lock} 再試`, { cause: error });
      await sleep(LOCK_RETRY);
    }
  }
  try {
    return await work();
  } finally {
    await rm(lock);
  }
}
