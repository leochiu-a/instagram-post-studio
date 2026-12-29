import type { PostFileMeta } from "./post-file";

/** Instagram 的上限 */
export const MAX_CAPTION = 2200;

/** studio 可以改的發布資訊。created 與 aiGenerated 只在檔案裡改 */
export const PUBLICATION_FIELDS = [
  "caption",
  "comment",
  "instagram",
  "scheduled",
  "published",
] as const;
export type Publication = Pick<PostFileMeta, (typeof PUBLICATION_FIELDS)[number]>;

export type PublishState = "draft" | "pending" | "published";

export const PUBLISH_LABEL: Record<PublishState, string> = {
  draft: "未發布",
  pending: "待確認",
  published: "已發布",
};

/** studio 的標示與 publish-ig 的防重發看同一個判斷，不會畫面寫已發布、指令卻又發一次 */
export function publishState({ instagram, published }: PostFileMeta): PublishState {
  if (instagram.startsWith("pending:")) return "pending";
  return instagram || published ? "published" : "draft";
}

/** 發了的看實際發布時間，還沒發的看預計。都沒有的排最前面，才看得到還有誰沒排 */
function publishTime({ published, scheduled }: PostFileMeta): number {
  const time = Date.parse(published || scheduled);
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

/** 清單的順序：發文時間新的在前，跟 IG 個人頁一樣。同時間的看誰後建立 */
export const byPublishTime = (a: PostFileMeta, b: PostFileMeta) =>
  publishTime(b) - publishTime(a) || b.created.localeCompare(a.created);

/** instagram 欄位也可能是 pending:<id> 或 media:<id>，只有網址才能點 */
export const publishedUrl = ({ instagram }: PostFileMeta) =>
  /^https?:\/\//.test(instagram) ? instagram : null;

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** ISO → datetime-local 的值（本地時間、到分鐘）。空的或認不得的時間是空字串 */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const WEEKDAYS = "日一二三四五六";

/** `12/30 週三` */
export function formatDay(time: string): string {
  const date = new Date(time);
  return `${date.getMonth() + 1}/${date.getDate()} 週${WEEKDAYS[date.getDay()]}`;
}

/** `12/30 週三 18:00` */
export const formatDayTime = (time: string) => `${formatDay(time)} ${toLocalInput(time).slice(-5)}`;

export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : "");
