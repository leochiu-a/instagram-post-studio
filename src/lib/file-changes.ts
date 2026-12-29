/** 有改動會通知網頁的資料夾 */
export const FOLDERS = {
  posts: "content/posts",
  threads: "content/threads",
  images: "public/post-images",
};
type Folder = keyof typeof FOLDERS;

const listeners = new Set<{ folder: Folder; listener: () => void }>();
let source: EventSource | null = null;
/** 斷過線的話，中間的改動沒有收到，接回來要全部重讀 */
let missed = false;

function connect() {
  source = new EventSource("/api/changes");
  source.addEventListener("message", ({ data }) => {
    for (const { folder, listener } of listeners) if (folder === data) listener();
  });
  source.addEventListener("open", () => {
    if (missed) for (const { listener } of listeners) listener();
    missed = false;
  });
  source.addEventListener("error", () => {
    missed = true;
  });
}

function disconnect() {
  source?.close();
  source = null;
  missed = true;
}

/** 瀏覽器對同一個網站的連線數有限，看不到的分頁就先斷開，回來再接 */
function update() {
  const wanted = listeners.size > 0 && document.visibilityState === "visible";
  if (wanted && !source) connect();
  if (!wanted && source) disconnect();
}

/** 檔案被別的程式改了就呼叫，例如 Claude 改了貼文 */
export function onFilesChanged(folder: Folder, listener: () => void): () => void {
  if (listeners.size === 0) document.addEventListener("visibilitychange", update);
  const entry = { folder, listener };
  listeners.add(entry);
  update();
  return () => {
    listeners.delete(entry);
    if (listeners.size === 0) document.removeEventListener("visibilitychange", update);
    update();
  };
}
