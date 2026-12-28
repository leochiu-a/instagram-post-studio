"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** 停手多久才寫回貼文。跟 Markdown 面板套用到逐頁的節奏一致 */
const COMMIT_DELAY = 600;

/**
 * 正在打的字先留在欄位裡，停手或離開時才寫回貼文：寫回會重畫整個編輯器
 * （每張預覽、縮圖、Markdown 面板），每個字都寫一次就跟不上打字。
 *
 * 畫布上的文字與逐頁表單共用。欄位離開焦點時要呼叫 commit。
 */
export function useDraftValue(value: string, onChange: (value: string) => void) {
  /** 還沒寫回的內容，null 是已經跟貼文一致 */
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const latestOnChange = useRef(onChange);
  useEffect(() => {
    latestOnChange.current = onChange;
  });

  const commit = useCallback(() => {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    latestOnChange.current(pending.current);
    pending.current = null;
    setDraft(null);
  }, []);

  const edit = (next: string) => {
    pending.current = next;
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(commit, COMMIT_DELAY);
  };

  useEffect(() => {
    // capture：要搶在 post-store 的 flushOnHide 之前寫回，關分頁那次存檔才包含最後幾個字
    document.addEventListener("visibilitychange", commit, { capture: true });
    return () => {
      document.removeEventListener("visibilitychange", commit, { capture: true });
      // 上一頁這種離開方式不會觸發 blur
      commit();
    };
  }, [commit]);

  return { value: draft ?? value, edit, commit };
}
