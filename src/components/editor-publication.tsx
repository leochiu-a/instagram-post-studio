"use client";

import { ExternalLinkIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PostFileMeta } from "@/lib/post-file";
import {
  fromLocalInput,
  MAX_CAPTION,
  type Publication,
  PUBLISH_LABEL,
  publishedUrl,
  publishState,
  toLocalInput,
} from "@/lib/publication";
import { cn } from "@/lib/utils";

interface EditorPublicationProps {
  meta: PostFileMeta;
  onChange: (changes: Partial<Publication>) => void;
}

/** 發布狀態、貼文連結，以及跟圖片一起發出去的 caption 與第一則留言 */
export function EditorPublication({ meta, onChange }: EditorPublicationProps) {
  const state = publishState(meta);
  const url = publishedUrl(meta);

  return (
    <>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <Badge variant={state === "published" ? "default" : "secondary"}>
          {PUBLISH_LABEL[state]}
        </Badge>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            在 Instagram 開啟
            <ExternalLinkIcon data-icon="inline-end" />
          </a>
        )}
      </div>

      {state === "draft" && (
        <Field>
          <FieldLabel htmlFor="post-scheduled">預計發布</FieldLabel>
          <Input
            id="post-scheduled"
            type="datetime-local"
            max="9999-12-31T23:59"
            value={toLocalInput(meta.scheduled)}
            onChange={(event) => onChange({ scheduled: fromLocalInput(event.target.value) })}
          />
          <FieldDescription>只標在清單上，時間到不會自動發</FieldDescription>
        </Field>
      )}

      <Field>
        <FieldLabel htmlFor="post-published">發布時間</FieldLabel>
        <Input
          id="post-published"
          type="datetime-local"
          max="9999-12-31T23:59"
          value={toLocalInput(meta.published)}
          onChange={(event) => onChange({ published: fromLocalInput(event.target.value) })}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="post-instagram">貼文連結</FieldLabel>
        <Input
          id="post-instagram"
          inputMode="url"
          placeholder="https://www.instagram.com/p/…"
          value={meta.instagram}
          onChange={(event) => onChange({ instagram: event.target.value.trim() })}
        />
        {state === "pending" && (
          <FieldDescription>
            上次發布沒有等到結果。先到 Instagram 確認：有發出去就貼上連結，沒有就清空這一欄。
          </FieldDescription>
        )}
      </Field>

      <Field>
        <div className="flex items-baseline justify-between gap-2">
          <FieldLabel htmlFor="post-caption">Caption</FieldLabel>
          <span
            className={cn(
              "text-muted-foreground font-mono text-xs tabular-nums",
              meta.caption.length > MAX_CAPTION && "text-destructive",
            )}
          >
            {meta.caption.length} / {MAX_CAPTION}
          </span>
        </div>
        <Textarea
          id="post-caption"
          className="min-h-48"
          placeholder="還沒有寫 caption"
          value={meta.caption}
          onChange={(event) => onChange({ caption: event.target.value })}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="post-comment">第一則留言</FieldLabel>
        <Textarea
          id="post-comment"
          placeholder="通常放來源連結"
          value={meta.comment}
          onChange={(event) => onChange({ comment: event.target.value })}
        />
      </Field>
    </>
  );
}
