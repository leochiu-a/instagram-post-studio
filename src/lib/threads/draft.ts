/** Threads 一則最多 500 字 */
export const MAX_LENGTH = 500;

/** Claude 不知道、要使用者自己補的地方寫成 `【待補：…】` */
const BLANK = "【待補";

/** 草稿還不能貼到 Threads 的原因，可以就是 null */
export function draftProblem(draft: string): string | null {
  if (draft.trim() === "") return "還沒寫內容";
  if (draft.includes(BLANK)) return "還有【待補】沒填";
  if (draft.length > MAX_LENGTH) return `超過 ${MAX_LENGTH} 字，現在 ${draft.length} 字`;
  return null;
}
