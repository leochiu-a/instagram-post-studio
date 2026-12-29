"use client";

import { useState } from "react";
import { SuggestionRow } from "@/components/suggestion-row";
import { NothingYet, Section, ThreadsMain } from "@/components/threads-parts";
import type { Suggestion } from "@/lib/threads/types";
import { useSuggestions } from "@/lib/threads/use-suggestions";

type Reply = Suggestion & Required<Pick<Suggestion, "replyTo">>;
const isReply = (suggestion: Suggestion): suggestion is Reply => suggestion.replyTo !== undefined;

/** 網址裡的 `@帳號` */
const authorOf = ({ replyTo }: Reply) => new URL(replyTo.url).pathname.split("/")[1];

export function ThreadsReplies() {
  const { suggestions, error, update } = useSuggestions();
  const [selected, setSelected] = useState<string | null>(null);
  const replies = suggestions?.filter(isReply) ?? [];
  const groups = [
    { title: "別人的貼文", replies: replies.filter(({ replyTo }) => !replyTo.onMyPost) },
    { title: "你貼文底下的留言", replies: replies.filter(({ replyTo }) => replyTo.onMyPost) },
  ].filter((group) => group.replies.length > 0);

  return (
    <ThreadsMain title="回文">
      {groups.map((group) => (
        <Section key={group.title} title={group.title}>
          <ul>
            {group.replies.map((reply) => (
              <SuggestionRow
                key={reply.id}
                suggestion={reply}
                label={authorOf(reply)}
                summary={reply.replyTo.text}
                expanded={selected === reply.id}
                onToggle={() => setSelected(selected === reply.id ? null : reply.id)}
                onUpdate={update}
              />
            ))}
          </ul>
        </Section>
      ))}
      {groups.length === 0 && (
        <NothingYet
          loading={suggestions === null}
          error={error}
          title="目前沒有要回的"
          hint="跟 Claude 說「幫我找可以回的 Threads」，找到的貼文和草稿就會列在這裡。"
        />
      )}
    </ThreadsMain>
  );
}
