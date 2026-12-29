"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { request } from "@/lib/api-client";
import { onFilesChanged } from "@/lib/file-changes";
import type { SuggestionChanges } from "./suggestion-files";
import type { Suggestion } from "./types";

/** 改一則。回傳有沒有存進去，沒有的話原因已經跳出來了 */
export type UpdateSuggestion = (id: string, changes: SuggestionChanges) => Promise<boolean>;

type Edits = Omit<SuggestionChanges, "status">;

const SuggestionsContext = createContext<{
  /** 還沒處理的，null 是還在讀 */
  suggestions: Suggestion[] | null;
  /** 最近送出的 */
  done: Suggestion[];
  error: string | null;
  update: UpdateSuggestion;
  load: () => Promise<void>;
} | null>(null);

/** 把修改疊上去。x 是空字串就是清掉 */
const withEdits = (
  row: Suggestion,
  { x = row.x, ...edits }: SuggestionChanges & Pick<Suggestion, "doneAt"> = {},
): Suggestion => ({ ...row, ...edits, x: x || undefined });

const SETTLED_MESSAGE = { done: "已複製，貼上就能送出", skipped: "已跳過" };

/** 放在最外層：切去別頁或貼文編輯器再回來，沒存到的草稿還在，「復原」改的也是同一份清單 */
export function SuggestionsProvider({ children }: { children: ReactNode }) {
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** 每則還沒存到的修改。下一次存會一起帶，重試送的也永遠是最新的 */
  const unsaved = useRef(new Map<string, Edits>());
  /** 存成功幾次了 */
  const saves = useRef(0);

  /** 重新讀清單。還沒存到的修改疊回去；清單裡已經沒有那則的話，整則留著 */
  const load = useCallback(async () => {
    try {
      let rows: Suggestion[];
      let savesBefore: number;
      // 讀到一半剛好存了東西，讀到的可能是存之前的，要再讀一次
      do {
        savesBefore = saves.current;
        rows = await request<Suggestion[]>("/api/threads/suggestions");
      } while (saves.current !== savesBefore);
      const ids = new Set(rows.map(({ id }) => id));
      setSuggestions((current) => [
        ...rows.map((row) => withEdits(row, unsaved.current.get(row.id))),
        ...(current ?? []).filter(({ id }) => unsaved.current.has(id) && !ids.has(id)),
      ]);
      setError(null);
    } catch (reason) {
      setError((reason as Error).message);
    }
  }, []);

  const apply = (id: string, changes: Parameters<typeof withEdits>[1]) =>
    setSuggestions(
      (current) =>
        current?.map((each) => (each.id === id ? withEdits(each, changes) : each)) ?? null,
    );

  const update: UpdateSuggestion = async (id, { status, ...edits }) => {
    // 打的字先留在畫面上，存不進去也不會不見；處理完沒則要存進去才算
    apply(id, edits);
    const sent: Edits = { ...unsaved.current.get(id), ...edits };
    unsaved.current.set(id, sent);
    const errorToast = `unsaved-${id}`;
    let saved: Suggestion;
    try {
      saved = await request<Suggestion>(`/api/threads/suggestions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ ...sent, status }),
        // 關掉分頁那一刻送出的也要送完
        keepalive: true,
      });
    } catch (reason) {
      // 又有更新的一次在存了，成不成功由那一次說
      if (!status && unsaved.current.get(id) !== sent) return false;
      toast.error((reason as Error).message, {
        id: errorToast,
        // 複製並打開、跳過的按鈕還在，再按一次就好
        action: !status && { label: "再試一次", onClick: () => void update(id, {}) },
      });
      return false;
    }
    saves.current += 1;
    // 送出之後又改過的話，還沒存到的與失敗提示都留給那一次處理
    if (unsaved.current.get(id) === sent) {
      unsaved.current.delete(id);
      toast.dismiss(errorToast);
    }
    if (status) apply(id, { status, doneAt: saved.doneAt });
    // 換過頁的話，處理完的那則已經不在手上的清單裡，要讀回來
    if (status === "open") void load();
    if (status === "done" || status === "skipped") {
      toast(SETTLED_MESSAGE[status], {
        action: { label: "復原", onClick: () => void update(id, { status: "open" }) },
      });
    }
    return true;
  };

  const open = suggestions?.filter(({ status }) => status === "open") ?? null;
  const done = suggestions?.filter(({ status }) => status === "done") ?? [];
  return (
    <SuggestionsContext value={{ suggestions: open, done, error, update, load }}>
      {children}
    </SuggestionsContext>
  );
}

/** 每次進到用它的頁面都重新讀，頁面開著時檔案有改動也會重讀 */
export function useSuggestions() {
  const context = useContext(SuggestionsContext);
  if (!context) throw new Error("useSuggestions 要放在 SuggestionsProvider 裡面");
  const { load } = context;
  useEffect(() => {
    void load();
    return onFilesChanged("threads", () => void load());
  }, [load]);
  return context;
}
