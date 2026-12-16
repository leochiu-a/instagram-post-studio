import { setTimeout as sleep } from "node:timers/promises";

/**
 * Instagram API with Unified Login。新建的 Meta app 已經不能用 Instagram Login。
 * https://developers.facebook.com/docs/instagram-platform/content-publishing/
 */
const VERSION = "v27.0";
export const INSTAGRAM_API = "https://graph.facebook.com";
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
  /** 有 body 就是 POST，沒有就是 GET */
  async function call(path: string, body?: object): Promise<Reply> {
    // token 放 header，不放網址，錯誤訊息與 log 才不會帶到它
    const response = await fetch(`${apiUrl}/${VERSION}/${path}`, {
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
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

  const create = async (path: string, body: object) => field(await call(path, body), "id");

  return {
    /** token 綁在商家底下，可能同時授權好幾個帳號；不猜要發到哪一個 */
    async account(): Promise<{ id: string; username: string }> {
      const { data } = await call("me/assigned_instagram_accounts?fields=id,username");
      const accounts = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      if (accounts.length !== 1) {
        throw new Error(`token 要剛好一個 Instagram 帳號，現在有 ${accounts.length} 個`);
      }
      return { id: field(accounts[0], "id"), username: field(accounts[0], "username") };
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
