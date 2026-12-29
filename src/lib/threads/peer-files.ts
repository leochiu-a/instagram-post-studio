import { join } from "node:path";
import { isCount, isLocalTime, isPostId, isRecord, isText } from "./checks";
import { readJson, writeJson } from "./json-file";
import type { PeerReview } from "./types";

const PEERS_FILE = "content/threads/peers.json";

const isGap = (gap: unknown) => isRecord(gap) && isText(gap.title) && isText(gap.detail);

const isPeerPost = (post: unknown) =>
  isRecord(post) &&
  isPostId(post.id) &&
  isText(post.text) &&
  isCount(post.likes) &&
  isText(post.why);

function invalidPeerFields(peer: unknown): string[] {
  if (!isRecord(peer)) return ["要是一個物件"];
  const invalid: string[] = [];
  if (!isText(peer.handle) || !/^[\w.]+$/.test(peer.handle)) invalid.push("handle（不要帶 @）");
  if (!isCount(peer.followers)) invalid.push("followers");
  if (peer.recentViews !== null && !isCount(peer.recentViews)) invalid.push("recentViews");
  if (!isText(peer.does)) invalid.push("does");
  if (!isText(peer.learn)) invalid.push("learn");
  if (!Array.isArray(peer.posts) || !peer.posts.every(isPeerPost))
    invalid.push("posts（每篇要有 id、text、likes、why）");
  return invalid;
}

function problemsIn(review: unknown): string[] {
  if (!isRecord(review)) return ["整份要是一個 JSON 物件"];
  const { checkedOn, gaps, peers } = review;
  const problems: string[] = [];
  if (!isText(checkedOn) || !isLocalTime(`${checkedOn}T00:00`))
    problems.push("checkedOn 要像 2026-12-29");
  if (!Array.isArray(gaps) || !gaps.every(isGap)) problems.push("gaps 每一條要有 title、detail");
  if (!Array.isArray(peers) || peers.length === 0) return [...problems, "peers 至少要有一個帳號"];
  for (const [index, peer] of peers.entries()) {
    const invalid = invalidPeerFields(peer);
    if (invalid.length > 0) problems.push(`第 ${index + 1} 個帳號：${invalid.join("、")}`);
  }
  return problems;
}

export function createPeerFiles(root: string) {
  const path = join(root, PEERS_FILE);
  return {
    /** 還沒看過同行就是 null */
    read: () => readJson<PeerReview | null>(path, null),
    /** 整份換掉，回傳存好的。有一個欄位不對就不存 */
    save: async (review: unknown): Promise<PeerReview> => {
      const problems = problemsIn(review);
      if (problems.length > 0) throw new Error(`這些欄位不對：\n${problems.join("\n")}`);
      await writeJson(path, review);
      return review as PeerReview;
    },
  };
}

export const peerFiles = createPeerFiles(process.cwd());
