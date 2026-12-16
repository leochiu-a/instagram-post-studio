import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";

const KEYS = [
  "INSTAGRAM_ACCESS_TOKEN",
  "R2_ENDPOINT",
  "R2_BUCKET",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_PUBLIC_URL",
] as const;

export type PublishEnv = Record<(typeof KEYS)[number], string>;

/** 只認檔案裡的值，不看 shell 的環境變數 —— 換 token 時只有一個地方要改 */
export async function readEnv(path: string): Promise<PublishEnv> {
  const values = parseEnv(await readFile(path, "utf8").catch(() => ""));
  const missing = KEYS.filter((key) => !values[key]);
  if (missing.length > 0) {
    throw new Error(`.env.local 少了 ${missing.join("、")}，填法看 .env.example`);
  }
  // 貼上時夾到換行或中文的話，fetch 會把整個值印在錯誤訊息裡，所以先在這裡擋下
  const malformed = KEYS.filter((key) => !/^[\x21-\x7e]+$/.test(values[key]!));
  if (malformed.length > 0) {
    throw new Error(`.env.local 的 ${malformed.join("、")} 夾到空白、換行或中文，請重新貼上`);
  }
  return values as PublishEnv;
}

/** 只換 token 那一行，註解與其他金鑰原樣留著 */
export async function saveToken(path: string, token: string): Promise<void> {
  const source = await readFile(path, "utf8");
  const line = /^INSTAGRAM_ACCESS_TOKEN=.*$/m;
  if (!line.test(source)) throw new Error("找不到 INSTAGRAM_ACCESS_TOKEN= 那一行");
  await writeFile(
    path,
    source.replace(line, () => `INSTAGRAM_ACCESS_TOKEN=${token}`),
    "utf8",
  );
}
