"use client";

import { useEffect, useState } from "react";
import { NothingYet, Section, ThreadsMain } from "@/components/threads-parts";
import { request } from "@/lib/api-client";
import { type Peer, type PeerReview, threadsUrl } from "@/lib/threads/types";

const LINK =
  "focus-visible:ring-ring/50 rounded-sm outline-none hover:underline focus-visible:ring-3";

/** 滿一萬寫成「1.3萬」，跟 Threads 上看到的一樣 */
const count = (value: number) =>
  value.toLocaleString(
    "zh-TW",
    value >= 10_000 ? { notation: "compact", maximumFractionDigits: 1 } : {},
  );

function reach({ followers, recentViews }: Peer) {
  const views = recentViews === null ? "" : ` · 近期 ${count(recentViews)} 次瀏覽`;
  return `${count(followers)} 位粉絲${views}`;
}

function PeerSection({ peer }: { peer: Peer }) {
  return (
    <Section
      title={
        <a
          href={`https://www.threads.com/@${peer.handle}`}
          target="_blank"
          rel="noreferrer"
          className={LINK}
        >
          @{peer.handle}
        </a>
      }
      hint={reach(peer)}
    >
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[4rem_1fr]">
        <dt className="text-muted-foreground">怎麼發</dt>
        <dd className="mb-2 sm:mb-0">{peer.does}</dd>
        <dt className="text-muted-foreground">可以學</dt>
        <dd>{peer.learn}</dd>
      </dl>
      <ul className="flex flex-col">
        {peer.posts.map((post) => (
          <li key={post.id} className="flex flex-col gap-0.5 border-t py-2.5 text-sm">
            <div className="flex items-baseline gap-3">
              <a
                href={threadsUrl(post.id, peer.handle)}
                target="_blank"
                rel="noreferrer"
                className={`${LINK} truncate font-medium`}
              >
                {post.text}
              </a>
              <span className="text-muted-foreground ml-auto shrink-0 tabular-nums">
                {post.likes.toLocaleString("en-US")} 讚
              </span>
            </div>
            <p className="text-muted-foreground">{post.why}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Review({ review }: { review: PeerReview }) {
  return (
    <>
      <Section title="你跟他們的差別" hint={`${review.checkedOn} 看的`}>
        <ul className="flex flex-col gap-3 text-sm">
          {review.gaps.map(({ title, detail }) => (
            <li key={title}>
              <p className="font-medium">{title}</p>
              <p className="text-muted-foreground">{detail}</p>
            </li>
          ))}
        </ul>
      </Section>
      {review.peers.map((peer) => (
        <PeerSection key={peer.handle} peer={peer} />
      ))}
    </>
  );
}

export function ThreadsPeers() {
  /** undefined 是還在讀，null 是還沒看過 */
  const [review, setReview] = useState<PeerReview | null>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    request<PeerReview | null>("/api/threads/peers").then(setReview, (reason: Error) =>
      setError(reason.message),
    );
  }, []);

  return (
    <ThreadsMain title="同行">
      {review ? (
        <Review review={review} />
      ) : (
        <NothingYet
          loading={review === undefined}
          error={error}
          title="還沒看過同行"
          hint="跟 Claude 說「更新同行」，看完就會出現在這裡。"
        />
      )}
    </ThreadsMain>
  );
}
