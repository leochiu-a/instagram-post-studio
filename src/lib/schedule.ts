import { setTimeout as sleep } from "node:timers/promises";

export const AT_USAGE = "--at 要寫成 18:00 或 2026-12-19 18:00（本機時間）";

/** "18:00" 是今天；"2026-12-19 18:00" 是指定日期。都用本機時區 */
export function parseAt(text: string, now = new Date()): Date {
  const match = /^(?:(\d{4})-(\d{2})-(\d{2}) )?(\d{2}):(\d{2})$/.exec(text.trim());
  if (!match) throw new Error(AT_USAGE);
  const [, year, month, day, hour, minute] = match;
  const at = year
    ? new Date(+year, +month - 1, +day, +hour, +minute)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate(), +hour, +minute);
  // Date 會把 02-30、25:00 這種往後進位，進位過就是寫錯了
  const fields = [at.getHours(), at.getMinutes()];
  const expected = [+hour, +minute];
  if (year) {
    fields.push(at.getFullYear(), at.getMonth() + 1, at.getDate());
    expected.push(+year, +month, +day);
  }
  if (fields.some((value, index) => value !== expected[index])) throw new Error(AT_USAGE);
  if (at <= now) throw new Error(`--at ${text} 已經過了`);
  return at;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 跟 --at 同一種寫法，例如 2026-12-18 18:00 */
export function formatAt(at: Date): string {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/**
 * 等到 at。每 30 秒對一次牆上時間：Mac 睡著再醒來時 timer 會少算睡掉的時間，
 * 一次睡到底的話醒來後還要再多等一整段
 */
export async function waitUntil(at: Date, signal: AbortSignal): Promise<void> {
  for (let left = at.getTime() - Date.now(); left > 0; left = at.getTime() - Date.now()) {
    // 內建的 sleep 被中斷時只說 "The operation was aborted"，換回呼叫端給的原因
    await sleep(Math.min(left, 30_000), undefined, { signal }).catch(() => {
      throw signal.reason;
    });
  }
}
