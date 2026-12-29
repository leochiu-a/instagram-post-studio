import { join } from "node:path";
import { readList, withLock, writeList } from "./json-file";
import { CATEGORIES, type ThreadsPost } from "./types";

/** 成效只留在本機：這個 repo 是公開的，整個 content/threads 都在 .gitignore 裡 */
const POSTS_FILE = "content/threads/posts.json";

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;

/** 收進來的一列哪些欄位不能用。空陣列就是沒問題 */
function invalidFields(post: ThreadsPost, ids: Set<string>): string[] {
  const invalid: string[] = [];
  if (typeof post.text !== "string") invalid.push("text");
  if (Number.isNaN(Date.parse(post.postedAt))) invalid.push("postedAt");
  if (!CATEGORIES.includes(post.category)) invalid.push(`category（要是${CATEGORIES.join("、")}）`);
  if (post.followUpOf !== undefined && (post.followUpOf === post.id || !ids.has(post.followUpOf)))
    invalid.push("followUpOf");
  if (!isCount(post.views)) invalid.push("views");
  invalid.push(
    ...(["profileViews", "follows"] as const).filter(
      (name) => post[name] !== null && !isCount(post[name]),
    ),
  );
  return invalid;
}

/** 收進來的一列。欄位還沒檢查過，缺的會從上次存的補 */
type SyncRow = Partial<Omit<ThreadsPost, "followUpOf" | "viewsWhenMeasured">> & {
  followUpOf?: string | null;
};

function merge(saved: ThreadsPost | undefined, row: SyncRow): ThreadsPost {
  const views = row.views ?? saved?.views;
  const followUpOf = row.followUpOf === undefined ? saved?.followUpOf : row.followUpOf;
  const profileViews = row.profileViews ?? null;
  const follows = row.follows ?? null;
  // 點擊、追蹤、當時的瀏覽是同一次量的，要換就整組換，混在一起比例會錯
  const complete =
    row.views !== undefined &&
    profileViews !== null &&
    (follows !== null || (saved?.follows ?? null) === null);
  const measured = complete
    ? { viewsWhenMeasured: views, profileViews, follows }
    : {
        viewsWhenMeasured: saved?.viewsWhenMeasured ?? null,
        profileViews: saved?.profileViews ?? null,
        follows: saved?.follows ?? null,
      };
  return {
    id: row.id,
    text: row.text ?? saved?.text,
    postedAt: row.postedAt ?? saved?.postedAt,
    category: row.category ?? saved?.category,
    ...(followUpOf && { followUpOf }),
    views,
    ...measured,
  } as ThreadsPost;
}

export function createThreadsFiles(root: string) {
  const path = join(root, POSTS_FILE);

  const list = () => readList<ThreadsPost>(path);

  /**
   * 把這次收到的成效併進檔案，回傳存好的全部貼文（新的在前）。
   *
   * 沒帶的欄位沿用上次的值，分類不用每次重填；洞察頁不再顯示的點擊與追蹤是 null，
   * 也沿用上次的。`followUpOf: null` 則是真的清掉。有一列不對就整批不存。
   */
  const sync = (rows: SyncRow[]): Promise<ThreadsPost[]> =>
    withLock(path, async () => {
      const posts = new Map((await list()).map((post) => [post.id, post]));
      for (const row of rows) {
        if (typeof row.id !== "string" || !/^[\w-]+$/.test(row.id))
          throw new Error(`id 不對：${JSON.stringify(row.id)}`);
        posts.set(row.id, merge(posts.get(row.id), row));
      }

      const ids = new Set(posts.keys());
      const problems = [...posts.values()].flatMap((post) => {
        const invalid = invalidFields(post, ids);
        return invalid.length > 0
          ? [`${post.id}「${String(post.text).slice(0, 20)}」：${invalid.join("、")}`]
          : [];
      });
      if (problems.length > 0) throw new Error(`這些貼文的欄位不對：\n${problems.join("\n")}`);

      const sorted = [...posts.values()].toSorted((a, b) => b.postedAt.localeCompare(a.postedAt));
      await writeList(path, sorted);
      return sorted;
    });

  return { list, sync };
}

export const threadsFiles = createThreadsFiles(process.cwd());
