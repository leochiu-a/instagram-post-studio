import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * 假的 Instagram API 與 R2，同一個本機 server：
 *   /v27.0/… 是 Instagram，/r2/… 是 R2 的 S3 API。
 * 測試看的是「打了哪些請求」，不攔截程式內部的任何函式。
 */
export interface Call {
  method: string;
  path: string;
  auth: string;
  body: Record<string, unknown>;
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export async function startFakeInstagram() {
  const calls: Call[] = [];
  /** 目前還在 R2 上的圖 */
  const stored = new Map<string, Buffer>();
  /** Instagram 來抓圖時拿到的內容，照建立容器的順序。抓不到是 undefined */
  const fetched: (Buffer | undefined)[] = [];
  /** 發布那一刻還在 R2 上的張數：太早刪圖的話這裡會是 0 */
  let storedAtPublish = 0;
  /** 指定某個路徑結尾要失敗："/comments" → 這個狀態碼與訊息 */
  const failures = new Map<string, { status: number; message: string }>();
  /** 容器的狀態，預設立刻處理完 */
  const state = { status: "FINISHED", pendingPolls: 0 };
  /** 來換新 token 時帶的舊 token */
  const refreshed: (string | null)[] = [];
  let nextId = 1;

  const server = createServer((request, response) => {
    void (async () => {
      const { pathname: path, searchParams } = new URL(request.url!, "http://localhost");
      const raw = await readBody(request);
      const isJson = raw.length > 0 && request.headers["content-type"]?.includes("json");
      const method = request.method!;
      const body = isJson ? (JSON.parse(raw.toString()) as Record<string, unknown>) : {};
      calls.push({ method, path, auth: request.headers.authorization ?? "", body });

      const reply = (status: number, content: unknown) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(content));
      };
      for (const [target, failure] of failures) {
        // "/comments" 不分 method；"DELETE /02.jpg" 只管那一種
        const [suffix, only = method] = target.split(" ").toReversed();
        if (only === method && path.endsWith(suffix)) {
          return reply(failure.status, { error: { message: failure.message } });
        }
      }

      if (path.startsWith("/r2/")) {
        if (method === "PUT") stored.set(path, raw);
        if (method === "DELETE") stored.delete(path);
        return reply(200, {});
      }
      if (path === "/refresh_access_token") {
        refreshed.push(searchParams.get("access_token"));
        return reply(200, { access_token: "IGAA-new-token", expires_in: 5_183_944 });
      }
      if (path.endsWith("/me")) return reply(200, { user_id: "178", username: "leo.web.dev" });
      if (path.endsWith("/media_publish")) storedAtPublish = stored.size;
      if (typeof body.image_url === "string") {
        fetched.push(stored.get(new URL(body.image_url).pathname));
      }
      if (method === "POST") return reply(200, { id: `id-${nextId++}` });
      return reply(200, {
        status_code: state.pendingPolls-- > 0 ? "IN_PROGRESS" : state.status,
        permalink: "https://www.instagram.com/p/fake/",
      });
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url,
    calls,
    stored,
    refreshed,
    fetched,
    storedAtPublish: () => storedAtPublish,
    failures,
    state,
    posts: (suffix: string) =>
      calls.filter((call) => call.method === "POST" && call.path.endsWith(suffix)),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
