import { CATEGORIES, type ThreadsPost } from "./types";

/** 比例跟它的分子。只有個位數的次數撐不起一個比例，要讓人看得出來 */
export interface Rate {
  value: number;
  count: number;
}

/** 一群貼文從「看到」到「追蹤」的漏斗。沒有數據的比例是 null，不是 0 */
export interface Funnel {
  posts: number;
  views: number;
  /** 點進檔案 ÷ 量到點擊那時候的瀏覽 */
  profile: Rate | null;
  /** 追蹤 ÷ 點進檔案 */
  follow: Rate | null;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const rate = (count: number, whole: number): Rate | null =>
  whole > 0 ? { value: count / whole, count } : null;

/** 加總後再相除：爆文的份量本來就該比較大。沒有數據的貼文分子分母都不算 */
export function funnel(posts: ThreadsPost[]): Funnel {
  const measured = posts.filter((post) => post.profileViews !== null);
  const withFollows = measured.filter((post) => post.follows !== null);
  return {
    posts: posts.length,
    views: sum(posts.map((post) => post.views)),
    profile: rate(
      sum(measured.map((post) => post.profileViews ?? 0)),
      sum(measured.map((post) => post.viewsWhenMeasured ?? 0)),
    ),
    follow: rate(
      sum(withFollows.map((post) => post.follows ?? 0)),
      sum(withFollows.map((post) => post.profileViews ?? 0)),
    ),
  };
}

/** 五類都列，沒寫過的類別也看得到是 0 篇 */
export const byCategory = (posts: ThreadsPost[]) =>
  CATEGORIES.map((category) => ({
    category,
    ...funnel(posts.filter((post) => post.category === category)),
  }));

/** 瀏覽到這個量，代表很多人對這個題目有興趣，值得再寫一篇接住他們 */
export const FOLLOW_UP_VIEWS = 10_000;

/** 爆了但還沒寫後續的貼文，順序照傳進來的（新的在前，越新越來得及接） */
export function awaitingFollowUp(posts: ThreadsPost[]): ThreadsPost[] {
  const followed = new Set(posts.map((post) => post.followUpOf));
  return posts.filter((post) => post.views >= FOLLOW_UP_VIEWS && !followed.has(post.id));
}
