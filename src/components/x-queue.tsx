import { toast } from "sonner";
import { Section } from "@/components/threads-parts";
import { Button } from "@/components/ui/button";
import type { Suggestion } from "@/lib/threads/types";
import type { UpdateSuggestion } from "@/lib/threads/use-suggestions";

/** X 的發文視窗，內容先填好 */
const composeUrl = (text: string) => `https://x.com/intent/post?${new URLSearchParams({ text })}`;

/** 發完 Threads、還沒決定要不要發到 X 的貼文。沒有就整區不顯示 */
export function XQueue({ done, onUpdate }: { done: Suggestion[]; onUpdate: UpdateSuggestion }) {
  const posts = done.filter(({ replyTo, x }) => !replyTo && !x);
  if (posts.length === 0) return null;

  async function settle({ id, draft }: Suggestion, x: "done" | "skipped") {
    if (!(await onUpdate(id, { x }))) return;
    toast(x === "done" ? "已帶到 X，按 Post 就送出" : "這篇不發到 X", {
      action: { label: "復原", onClick: () => void onUpdate(id, { x: "" }) },
    });
    if (x === "done") window.open(composeUrl(draft), "_blank", "noopener");
  }

  return (
    <Section title="同步到 X" hint="已經發到 Threads 的。文字會先填好，圖片要自己加。">
      <ul>
        {posts.map((post) => (
          <li key={post.id} className="flex flex-col gap-3 border-b py-3.5 last:border-0">
            <div className="flex flex-col gap-0.5">
              <span className="line-clamp-2">{post.draft.split("\n", 1)[0]}</span>
              {post.note && <span className="text-muted-foreground text-sm">{post.note}</span>}
            </div>
            <div className="flex gap-2">
              <Button size="lg" className="px-4" onClick={() => void settle(post, "done")}>
                帶到 X
              </Button>
              <Button
                size="lg"
                variant="ghost"
                className="px-4"
                onClick={() => void settle(post, "skipped")}
              >
                不發
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
