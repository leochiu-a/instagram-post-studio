/** 分類決定要不要照著多寫：同樣的瀏覽數，自己做的東西跟轉貼帶來的追蹤差很多 */
export const CATEGORIES = ["自製作品", "做法", "觀點", "消息", "轉貼"] as const;
export type Category = (typeof CATEGORIES)[number];

/** 一篇 Threads 主文與它最近一次收到的成效 */
export interface ThreadsPost {
  /** 網址 /post/ 後面那一段 */
  id: string;
  text: string;
  /** ISO 時間 */
  postedAt: string;
  category: Category;
  /** 這篇是哪一篇的後續文 */
  followUpOf?: string;
  views: number;
  /** 最後一次量到 profileViews 時的瀏覽數，算點擊率用。之後瀏覽會繼續漲，點擊卻停在那時候 */
  viewsWhenMeasured: number | null;
  /** 看完貼文點進個人檔案的次數。洞察頁只留最近的貼文，沒收到就是 null，不是 0 */
  profileViews: number | null;
  /** 這篇帶來的追蹤，跟 profileViews 一樣可能沒有數據 */
  follows: number | null;
}

export const threadsUrl = (id: string) => `https://www.threads.com/@leo.web.dev/post/${id}`;

/** 一則回文或貼文的建議。由使用者自己送出，這裡只記他處理了沒 */
export interface Suggestion {
  id: string;
  /** 要回的那則貼文或留言。沒有就是要發的新貼文 */
  replyTo?: {
    url: string;
    text: string;
    /** 是使用者自己貼文底下的留言，不是別人的貼文 */
    onMyPost?: boolean;
  };
  /** 為什麼值得回（回文一定要有），或貼文要配什麼圖 */
  note?: string;
  draft: string;
  /** 使用者改過草稿。換新的一批時不能丟掉 */
  edited?: true;
  /** 打算什麼時候發，本機時間 `2026-12-30T12:00`。只有貼文會排，沒有就是還沒排 */
  publishAt?: string;
  status: "open" | "done" | "skipped";
}
