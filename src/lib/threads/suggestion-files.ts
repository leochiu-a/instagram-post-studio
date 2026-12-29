import { join } from "node:path";
import { StoreError } from "../post-files";
import { isLocalTime, isPostId, isText } from "./checks";
import { draftProblem, MAX_LENGTH } from "./draft";
import { readJson, withLock, writeJson } from "./json-file";
import type { Suggestion } from "./types";

/** 跟成效一樣只留在本機，整個 content/threads 都在 .gitignore 裡 */
const SUGGESTIONS_FILE = "content/threads/suggestions.json";

/** 頁面會直接打開這個網址，所以只收 Threads 的貼文 */
const POST_URL = /^https:\/\/www\.threads\.com\/@[\w.]+\/post\/([\w-]+)$/;

/** 收進來的一列。回文的 id 就是對方貼文的 id，不用另外帶 */
type SuggestionInput = Partial<Omit<Suggestion, "status">>;

function parse({ id: givenId, replyTo, note, draft, publishAt }: SuggestionInput): Suggestion {
  const id = replyTo ? POST_URL.exec(replyTo.url)?.[1] : givenId;
  const invalid: string[] = [];
  if (!isPostId(id))
    invalid.push(replyTo ? "url（要是 Threads 貼文的網址）" : "id（英數、- 或 _）");
  if (replyTo && !isText(replyTo.text)) invalid.push("text");
  if ((replyTo || note !== undefined) && !isText(note)) invalid.push("note");
  if (!isText(draft) || draft.length > MAX_LENGTH) invalid.push(`draft（1～${MAX_LENGTH} 字）`);
  if (publishAt !== undefined && !isLocalTime(publishAt))
    invalid.push("publishAt（要像 2026-12-30T12:00）");
  if (invalid.length > 0)
    throw new Error(`${replyTo?.url ?? givenId ?? "沒有 id 的貼文"}：${invalid.join("、")} 不對`);
  return {
    id,
    ...(replyTo && {
      replyTo: {
        url: replyTo.url,
        text: replyTo.text,
        ...(replyTo.onMyPost && { onMyPost: true }),
      },
    }),
    ...(note && { note }),
    draft,
    ...(publishAt && { publishAt }),
    status: "open",
  } as Suggestion;
}

/** 頁面列最近 7 天，多留一天才不會少掉最早那天的早上 */
const RECENT_DAYS = 8;

/** publishAt 和 x 給空字串就是清掉 */
export type SuggestionChanges = Partial<Pick<Suggestion, "status" | "draft" | "publishAt">> & {
  x?: NonNullable<Suggestion["x"]> | "";
};

export function createSuggestionFiles(root: string) {
  const path = join(root, SUGGESTIONS_FILE);
  const readAll = () => readJson<Suggestion[]>(path, []);

  /** 還沒處理的 */
  const list = async () => (await readAll()).filter(({ status }) => status === "open");

  /** 還沒處理的，加上最近送出的：頁面要算這幾天做了幾則 */
  const recent = async () => {
    const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
    return (await readAll()).filter(
      ({ status, doneAt }) => status === "open" || (doneAt !== undefined && doneAt >= since),
    );
  };

  /**
   * 收新的一批，回傳已經有、所以沒動的 id。
   *
   * 沒處理的舊回文會被換掉：過了幾天就沒人看了。排好的貼文和改到一半的回文留著。
   * 已經有的一律不動，處理過的不會再建議一次。
   */
  const add = (rows: SuggestionInput[]) =>
    withLock(path, async () => {
      const batch = rows.map(parse);
      const ids = batch.map(({ id }) => id);
      const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
      if (repeated.length > 0) throw new Error(`這些建議重複了：${repeated.join("、")}`);

      const saved = await readAll();
      const savedById = new Map(saved.map((each) => [each.id, each]));
      const hasReplies = batch.some(({ replyTo }) => replyTo);
      const kept = saved.filter(
        ({ replyTo, status, edited }) => !(hasReplies && replyTo && status === "open" && !edited),
      );
      await writeJson(path, [
        ...kept,
        // 還沒處理的回文照新的順序排，內容用存著的那份
        ...batch.map((row) => savedById.get(row.id) ?? row).filter((row) => !kept.includes(row)),
      ]);
      return ids.filter((id) => savedById.has(id));
    });

  /** 改草稿、排時間、標成處理過、標成發到 X 了 */
  const update = (id: string, { publishAt, x, ...changes }: SuggestionChanges) =>
    withLock(path, async () => {
      const suggestions = await readAll();
      const current = suggestions.find((each) => each.id === id);
      if (!current) throw new StoreError("這則已經換掉了，重新整理看新的", 404);

      const next: Suggestion = { ...current, ...changes };
      if (next.draft !== current.draft) next.edited = true;
      if (publishAt) next.publishAt = publishAt;
      if (publishAt === "") delete next.publishAt;
      if (x) next.x = x;
      // 退回去重發 Threads 的話，X 也要重新決定
      if (x === "" || next.status !== "done") delete next.x;
      const problem = next.status === "done" ? draftProblem(next.draft) : null;
      if (problem) throw new StoreError(problem, 400);

      if (next.status !== "done") delete next.doneAt;
      else if (current.status !== "done") next.doneAt = new Date().toISOString();

      await writeJson(
        path,
        suggestions.map((each) => (each === current ? next : each)),
      );
      return next;
    });

  return { list, recent, add, update };
}

export const suggestionFiles = createSuggestionFiles(process.cwd());
