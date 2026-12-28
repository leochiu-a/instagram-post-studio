"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** 停手多久才寫回貼文。跟 Markdown 面板套用到逐頁的節奏一致 */
const COMMIT_DELAY = 600;

/** 高度跟著內容長，不出現捲軸 —— 外層版位自己會裁，跟顯示時的行為一致 */
function fitHeight(node: HTMLTextAreaElement | null) {
  if (!node) return;
  node.style.height = "auto";
  node.style.height = `${node.scrollHeight}px`;
}

interface SlideTextProps {
  value: string;
  /** 沒給就只是純顯示 —— 縮圖列與匯出用的那份不能被點進去改 */
  onChange?: (value: string) => void;
  /** 內文可以換行；標題類的欄位按 Enter 就是「改好了」 */
  multiline?: boolean;
  /** 平常的樣子（例如 RichText 排好的粗體與程式碼 chip） */
  children: React.ReactNode;
}

/**
 * 畫布上點了就能改的一段字，跟 Canva、Figma 的文字框一樣。
 *
 * 編輯時換成同字級、同行高的 textarea，顯示的是原始文字 —— 粗體的 ** 與
 * 程式碼的反引號會露出來，跟 Obsidian 的 live preview 一樣：游標在哪，
 * 標記就在哪現形，改完離開才排回成品的樣子。用 contentEditable 直接改排好的
 * DOM 的話，這些標記沒地方放，存回 Markdown 會掉格式。
 */
export function SlideText({ value, onChange, multiline = false, children }: SlideTextProps) {
  /*
    框只圈住字本身。單行的欄位（例如內頁標題）外層是整條滿寬、靠右對齊的，
    撐滿的話框會連同左邊的頁碼一起圈進去 —— 所以單行是 inline-block、
    編輯時用 field-sizing 跟著字長；內文這種多行的才佔滿整個版位。
  */
  const box = multiline
    ? ({ display: "block", width: "100%" } as const)
    : ({ display: "inline-block", maxWidth: "100%", verticalAlign: "top" } as const);

  const [editing, setEditing] = useState(false);

  if (!onChange) return <>{children}</>;

  if (!editing) {
    return (
      <button
        type="button"
        title="點一下直接改字"
        className="slide-text"
        onClick={() => setEditing(true)}
        style={{
          ...box,
          padding: 0,
          border: 0,
          background: "transparent",
          font: "inherit",
          letterSpacing: "inherit",
          color: "inherit",
          textAlign: "inherit",
        }}
      >
        {children}
      </button>
    );
  }

  return (
    <SlideTextInput
      value={value}
      onChange={onChange}
      multiline={multiline}
      box={box}
      onDone={() => setEditing(false)}
    />
  );
}

interface SlideTextInputProps {
  value: string;
  onChange: (value: string) => void;
  multiline: boolean;
  box: React.CSSProperties;
  onDone: () => void;
}

/**
 * 正在打的字先留在這裡，停手或離開時才寫回貼文：寫回會重畫整個編輯器
 * （每張預覽、縮圖、Markdown 面板），每個字都寫一次就跟不上打字。
 */
function SlideTextInput({ value, onChange, multiline, box, onDone }: SlideTextInputProps) {
  /** 還沒寫回的內容，null 是已經跟貼文一致 */
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const original = useRef(value);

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

  return (
    <textarea
      ref={fitHeight}
      className="slide-text"
      data-editing
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- 點下去就是要開始打字
      autoFocus
      value={draft ?? value}
      rows={1}
      spellCheck={false}
      onFocus={(event) => {
        const end = event.currentTarget.value.length;
        event.currentTarget.setSelectionRange(end, end);
      }}
      onChange={(event) => {
        fitHeight(event.currentTarget);
        edit(multiline ? event.target.value : event.target.value.replace(/\n/g, ""));
      }}
      onBlur={() => {
        commit();
        onDone();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          edit(original.current);
          commit();
          onDone();
        } else if (event.key === "Enter" && !multiline && !event.nativeEvent.isComposing) {
          event.preventDefault();
          commit();
          onDone();
        }
      }}
      style={{
        ...box,
        fieldSizing: multiline ? undefined : "content",
        padding: 0,
        margin: 0,
        border: 0,
        resize: "none",
        overflow: "hidden",
        background: "transparent",
        font: "inherit",
        letterSpacing: "inherit",
        lineHeight: "inherit",
        color: "inherit",
        textAlign: "inherit",
      }}
    />
  );
}
