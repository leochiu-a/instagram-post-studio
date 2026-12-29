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

export const threadsUrl = (id: string, handle = "leo.web.dev") =>
  `https://www.threads.com/@${handle}/post/${id}`;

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
  /** 什麼時候送出的，ISO 時間。算每天做了幾則用 */
  doneAt?: string;
  /** 發完 Threads 的貼文，有沒有也發到 X。沒有這欄就是還沒決定 */
  x?: "done" | "skipped";
}

/** 某一天的總追蹤數 */
export interface FollowerDay {
  /** `2026-12-29` */
  date: string;
  followers: number;
}

/** 一次只改一件事，看漲追蹤有沒有變快 */
export interface Experiment {
  /** 想知道什麼 */
  question: string;
  /** 這段期間改變什麼 */
  change: string;
  startsOn: string;
  days: number;
}

/** 「今天」頁與實驗要的資料 */
export interface Growth {
  followers: FollowerDay[];
  experiments: Experiment[];
  /** 每篇貼文的發布時間 */
  postedAt: string[];
}

/** 主題相近、值得學的帳號 */
export interface Peer {
  /** 沒有 @ */
  handle: string;
  followers: number;
  /** 個人頁沒顯示就是 null，不是 0 */
  recentViews: number | null;
  /** 他們怎麼發文 */
  does: string;
  /** 使用者可以怎麼學 */
  learn: string;
  posts: { id: string; text: string; likes: number; why: string }[];
}

/** 最近一次看同行的結果。每次更新整份換掉 */
export interface PeerReview {
  /** `2026-12-29` */
  checkedOn: string;
  /** 使用者跟他們差在哪，以及怎麼補 */
  gaps: { title: string; detail: string }[];
  /** 最值得學的在前 */
  peers: Peer[];
}
