"use client";

import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { draftProblem } from "@/lib/threads/draft";
import type { Suggestion } from "@/lib/threads/types";
import type { UpdateSuggestion } from "@/lib/threads/use-suggestions";
import { useDraftValue } from "@/lib/use-draft-value";
import { cn } from "@/lib/utils";

function DraftEditor({
  suggestion: { id, replyTo, draft: saved },
  onUpdate,
}: {
  suggestion: Suggestion;
  onUpdate: UpdateSuggestion;
}) {
  const {
    value: draft,
    edit,
    commit,
  } = useDraftValue(saved, (next) => void onUpdate(id, { draft: next }));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const problemId = useId();

  async function copyAndOpen() {
    const found = draftProblem(draft);
    if (found) {
      setProblem(found);
      textarea.current?.focus();
      return;
    }
    setBusy(true);
    try {
      // 開了新分頁這頁就失去焦點、不能寫剪貼簿，所以最後才開；存不進去就不開
      await navigator.clipboard.writeText(draft);
      if (await onUpdate(id, { status: "done", draft }))
        window.open(replyTo?.url ?? "https://www.threads.com/", "_blank", "noopener");
    } catch {
      toast.error("沒辦法複製，請自己選取草稿複製");
    }
    setBusy(false);
  }

  async function skip() {
    setBusy(true);
    await onUpdate(id, { status: "skipped" });
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Textarea
          ref={textarea}
          aria-label={replyTo ? "回覆草稿" : "貼文草稿"}
          aria-invalid={problem !== null}
          aria-describedby={problemId}
          value={draft}
          onChange={(event) => {
            edit(event.target.value);
            setProblem(null);
          }}
          onBlur={commit}
        />
        <p id={problemId} aria-live="polite" className="text-destructive text-sm empty:hidden">
          {problem}
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="lg" className="px-4" disabled={busy} onClick={copyAndOpen}>
          複製並打開
        </Button>
        <Button size="lg" variant="ghost" className="px-4" disabled={busy} onClick={skip}>
          跳過
        </Button>
      </div>
    </div>
  );
}

/** 清單裡的一則：平常只有摘要，點了才攤開草稿 */
export function SuggestionRow({
  suggestion,
  label,
  summary,
  expanded,
  onToggle,
  onUpdate,
  children,
}: {
  suggestion: Suggestion;
  /** 第一行：誰的貼文，或什麼時候發 */
  label: ReactNode;
  summary: string;
  expanded: boolean;
  onToggle: () => void;
  onUpdate: UpdateSuggestion;
  /** 攤開後放在草稿上面的東西 */
  children?: ReactNode;
}) {
  const panelId = useId();
  return (
    <li className="border-b last:border-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
        className="hover:bg-muted/60 focus-visible:ring-ring/50 -mx-3 flex w-[calc(100%+1.5rem)] items-start gap-3 rounded-xl px-3 py-3.5 text-left transition-colors duration-100 outline-none focus-visible:ring-3"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-medium">{label}</span>
          <span className={cn("whitespace-pre-line", !expanded && "line-clamp-2")}>{summary}</span>
          {suggestion.note && (
            <span className="text-muted-foreground text-sm">{suggestion.note}</span>
          )}
        </span>
        <ChevronDownIcon
          className={cn(
            "text-muted-foreground mt-1 size-4 shrink-0 transition-transform duration-150",
            expanded && "rotate-180",
          )}
        />
      </button>
      <div id={panelId} hidden={!expanded} className="pt-1 pb-5">
        {expanded && (
          <div className="flex flex-col gap-3">
            {children}
            <DraftEditor suggestion={suggestion} onUpdate={onUpdate} />
          </div>
        )}
      </div>
    </li>
  );
}
