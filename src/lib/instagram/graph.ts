import { setTimeout as sleep } from "node:timers/promises";

/**
 * Instagram API with Instagram Login。
 * https://developers.facebook.com/docs/instagram-platform/content-publishing/
 */
const VERSION = "v27.0";
export const INSTAGRAM_API = "https://graph.instagram.com";
/** 文件建議最多等 5 分鐘；圖片通常幾秒就好 */
const PROCESSING_TIMEOUT = 5 * 60_000;

const REQUEST_TIMEOUT = 60_000;

/** Instagram 有回應、但拒絕了。連線中斷或逾時不會是這個 */
export class InstagramError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "InstagramError";
  }
}

/** 回應少了該有的欄位就停下來，不讓 "undefined" 被當成 id 往下傳 */
function field(reply: Record<string, unknown>, name: string): string {
  const value = reply[name];
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Instagram 的回應少了 ${name}`);
  }
  return String(value);
}

interface CarouselContent {
  children: string[];
  caption: string;
  aiGenerated: boolean;
}

type Reply = Record<string, unknown> & { error?: { message?: string } };

export function createInstagram(token: string, apiUrl: string, pollMs: number) {
  async function request(url: string, init: RequestInit): Promise<Reply> {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    }).catch((error: Error) => {
      const { code } = (error.cause ?? {}) as { code?: string };
      throw new Error(`連不到 Instagram（${code ?? error.name}）`);
    });
    const reply = (await response.json().catch(() => ({}))) as Reply;
    if (!response.ok) {
      const reason = (reply.error?.message ?? response.statusText).replaceAll(token, "***");
      throw new InstagramError(`Instagram 回了 ${response.status}：${reason}`, response.status);
    }
    return reply;
  }

  /** 有 body 就是 POST，沒有就是 GET */
  const call = (path: string, body?: object) =>
    request(`${apiUrl}/${VERSION}/${path}`, {
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
    });

  const create = async (path: string, body: object) => field(await call(path, body), "id");

  return {
    async me(): Promise<{ id: string; username: string }> {
      const reply = await call("me?fields=user_id,username");
      // 文件的範例包在 data 陣列裡，兩種形狀都接
      const me = (Array.isArray(reply.data) ? reply.data[0] : reply) as Record<string, unknown>;
      return { id: field(me, "user_id"), username: field(me, "username") };
    },
    /** 換一個從今天起算 60 天的 token。這支 API 只收網址參數，不收 header */
    async refreshToken(): Promise<string> {
      const query = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token });
      return field(await request(`${apiUrl}/refresh_access_token?${query}`, {}), "access_token");
    },
    createImage: (userId: string, imageUrl: string) =>
      create(`${userId}/media`, { image_url: imageUrl, is_carousel_item: true }),
    createCarousel: (userId: string, { children, caption, aiGenerated }: CarouselContent) =>
      create(`${userId}/media`, {
        media_type: "CAROUSEL",
        children: children.join(","),
        caption,
        // 只能標在輪播本身，標在子圖上會回錯
        ...(aiGenerated && { is_ai_generated: true }),
      }),
    publish: (userId: string, containerId: string) =>
      create(`${userId}/media_publish`, { creation_id: containerId }),
    comment: (mediaId: string, message: string) => create(`${mediaId}/comments`, { message }),
    permalink: async (mediaId: string) =>
      field(await call(`${mediaId}?fields=permalink`), "permalink"),
    async waitUntilReady(containerId: string, signal: AbortSignal): Promise<void> {
      const deadline = Date.now() + PROCESSING_TIMEOUT;
      while (Date.now() < deadline) {
        const { status_code: status } = await call(`${containerId}?fields=status_code`);
        if (status === "FINISHED") return;
        if (status !== "IN_PROGRESS") throw new Error(`Instagram 處理圖片失敗（${status}）`);
        await sleep(pollMs, undefined, { signal });
      }
      throw new Error("Instagram 處理圖片超過 5 分鐘");
    },
  };
}
