import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { StoreError } from "../post-files";

/** 內容還沒檢查過。壞掉就說是哪個檔案，頁面和指令都直接顯示這句 */
export async function parseJsonFile(path: string): Promise<unknown> {
  const source = await readFile(path, "utf8");
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new StoreError(`${path} 不是正確的 JSON：${(error as Error).message}`, 500);
  }
}

/** 自己存的檔案。還沒存過就是 `empty` */
export async function readJson<T>(path: string, empty: T): Promise<T> {
  try {
    return (await parseJsonFile(path)) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return empty;
    throw error;
  }
}

/** 先寫到旁邊再換上去，同時在讀的人才不會讀到寫一半的 */
export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const next = `${path}.next`;
  await writeFile(next, `${JSON.stringify(value, null, 2)}\n`, "utf8");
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
        throw new StoreError(`一直有別的程式在寫，沒有的話刪掉 ${lock} 再試`, 503);
      await sleep(LOCK_RETRY);
    }
  }
  try {
    return await work();
  } finally {
    await rm(lock);
  }
}
