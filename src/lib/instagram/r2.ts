import { AwsClient } from "aws4fetch";
import type { PublishEnv } from "./env";

/**
 * IG 只收公開網址，所以發布前把圖放上 R2、發完就刪。
 * 資料夾用隨機名稱：網址不會被猜到，中文 slug 也不用處理編碼。
 */
export function createTempImages(env: PublishEnv) {
  const client = new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
    // 預設會重試 10 次、越等越久，這裡失敗就早點說
    retries: 2,
  });
  const folder = crypto.randomUUID();
  const uploaded: string[] = [];
  const objectUrl = (key: string) =>
    `${env.R2_ENDPOINT.replace(/\/$/, "")}/${env.R2_BUCKET}/${key}`;

  async function send(method: "PUT" | "DELETE", key: string, body?: Buffer) {
    const response = await client.fetch(objectUrl(key), {
      method,
      body: body && new Uint8Array(body),
      headers: body && { "content-type": "image/jpeg" },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`R2 ${method} ${key} 失敗（${response.status}）`);
  }

  return {
    /** 回傳公開網址 */
    async upload(image: Buffer, index: number): Promise<string> {
      const key = `${folder}/${String(index + 1).padStart(2, "0")}.jpg`;
      // 先記下來：請求中斷時可能其實已經寫進去了，清理時一起刪
      uploaded.push(key);
      await send("PUT", key, image);
      return `${env.R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
    },
    /** 刪掉這次上傳的圖，回傳刪不掉的 */
    async clear(): Promise<string[]> {
      const results = await Promise.allSettled(uploaded.map((key) => send("DELETE", key)));
      return uploaded.filter((_, index) => results[index].status === "rejected");
    },
  };
}
