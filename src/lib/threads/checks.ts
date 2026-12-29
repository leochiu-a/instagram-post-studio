import { formatAt } from "../schedule";

/** 收進來的資料都是外部輸入，存之前用這些檢查 */

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

export const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

/** 網址 /post/ 後面那一段 */
export const isPostId = (value: unknown): value is string =>
  isText(value) && /^[\w-]+$/.test(value);

/** 本機時間 `2026-12-30T12:00`。轉成時間再寫回來要一樣：02-30 這種不存在的日期會不一樣 */
export const isLocalTime = (value: unknown): value is string =>
  isText(value) && formatAt(new Date(value)).replace(" ", "T") === value;

/** 日期 `2026-12-30` */
export const isDay = (value: unknown): value is string =>
  isText(value) && isLocalTime(`${value}T00:00`);
