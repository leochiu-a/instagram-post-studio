"use client";

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { request } from "@/lib/api-client";
import type { SuggestionChanges } from "./suggestion-files";
import type { Suggestion } from "./types";

/** 改一則。回傳有沒有存進去，沒有的話原因已經跳出來了 */
export type UpdateSuggestion = (id: string, changes: SuggestionChanges) => Promise<boolean>;

type Edits = Omit<SuggestionChanges, "status">;

const SuggestionsContext = createContext<{
  /** 還沒處理的，null 是還在讀 */
  suggestions: Suggestion[] | null;
  error: string | null;
  update: UpdateSuggestion;
} | null>(null);

const SETTLED_MESSAGE = { done: "已複製，貼上就能送出", skipped: "已跳過" };

/** 放在 Threads 各頁的外層：換頁之後按「復原」，改的還是同一份清單 */
export function SuggestionsProvider({ children }: { children: ReactNode }) {
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    request<Suggestion[]>("/api/threads/suggestions").then(setSuggestions, (reason: Error) =>
      setError(reason.message),
    );
  }, []);

  const apply = (id: string, changes: SuggestionChanges) =>
    setSuggestions(
      (current) =>
        current?.map((each) => (each.id === id ? { ...each, ...changes } : each)) ?? null,
    );

  /** 每則還沒存到的修改。下一次存會一起帶，重試送的也永遠是最新的 */
  const unsaved = useRef(new Map<string, Edits>());

  const update: UpdateSuggestion = async (id, { status, ...edits }) => {
    // 打的字先留在畫面上，存不進去也不會不見；處理完沒則要存進去才算
    apply(id, edits);
    const sent: Edits = { ...unsaved.current.get(id), ...edits };
    unsaved.current.set(id, sent);
    const errorToast = `unsaved-${id}`;
    try {
      await request(`/api/threads/suggestions/${encodeURIComponent(id)}`, {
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
    // 送出之後又改的還沒存到
    if (unsaved.current.get(id) === sent) unsaved.current.delete(id);
    toast.dismiss(errorToast);
    if (status) apply(id, { status });
    if (status === "done" || status === "skipped") {
      toast(SETTLED_MESSAGE[status], {
        action: { label: "復原", onClick: () => void update(id, { status: "open" }) },
      });
    }
    return true;
  };

  const open = suggestions?.filter(({ status }) => status === "open") ?? null;
  return (
    <SuggestionsContext value={{ suggestions: open, error, update }}>{children}</SuggestionsContext>
  );
}

export function useSuggestions() {
  const context = useContext(SuggestionsContext);
  if (!context) throw new Error("useSuggestions 要放在 SuggestionsProvider 裡面");
  return context;
}
