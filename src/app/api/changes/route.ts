import { watch } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { FOLDERS } from "@/lib/file-changes";

/** 一次存檔會連續通知好幾下，等它停了再說，也避免讀到寫一半的檔案 */
const SETTLE = 100;

/** 檔案一有改動就告訴開著的網頁是哪個資料夾。連線由網頁決定什麼時候關 */
export async function GET(request: Request) {
  const paths = FOLDERS.map((folder) => join(process.cwd(), "content", folder));
  await Promise.all(paths.map((path) => mkdir(path, { recursive: true })));

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      const timers = new Map<string, ReturnType<typeof setTimeout>>();
      const watchers = FOLDERS.map((folder, index) =>
        watch(paths[index], () => {
          clearTimeout(timers.get(folder));
          timers.set(
            folder,
            setTimeout(() => send(`data: ${folder}\n\n`), SETTLE),
          );
        }),
      );
      request.signal.addEventListener("abort", () => {
        for (const timer of timers.values()) clearTimeout(timer);
        for (const watcher of watchers) watcher.close();
      });
      send(": 開始監看\n\n");
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform" },
  });
}
