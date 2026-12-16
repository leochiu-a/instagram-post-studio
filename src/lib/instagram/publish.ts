import type { PostFileMeta } from "../post-file";
import type { createPostFiles } from "../post-files";
import { readEnv, saveToken } from "./env";
import { createInstagram, InstagramError } from "./graph";
import { createTempImages } from "./r2";

export interface PublishOptions {
  slug: string;
  files: ReturnType<typeof createPostFiles>;
  envFile: string;
  /** 只輸出圖片與預覽，不連 Instagram 也不上傳 */
  dryRun: boolean;
  /** 每頁一張 JPEG，照頁面順序 */
  render: () => Promise<Buffer[]>;
  confirm: (account: string) => Promise<boolean>;
  log: (line: string) => void;
  /** 使用者按了 Ctrl+C。只在發布之前有作用：發布一旦送出就把剩下的做完 */
  signal: AbortSignal;
  apiUrl: string;
  pollMs: number;
}

const MAX_CAPTION = 2200;
const MAX_HASHTAGS = 30;
const MAX_MENTIONS = 20;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** 輸出圖片之前就能擋的，先擋，不用等瀏覽器跑完 */
function checkMeta(meta: PostFileMeta) {
  if (meta.instagram.startsWith("pending:")) {
    throw new Error(
      "上次發布沒有等到結果，先到 Instagram 確認。沒有發出去的話，刪掉檔案裡的 instagram 欄位再重跑",
    );
  }
  if (meta.instagram) {
    throw new Error(`這篇已經發布過：${meta.instagram}。真的要重發，先刪掉檔案裡的 instagram 欄位`);
  }
  if (meta.caption.length > MAX_CAPTION) {
    throw new Error(`caption 有 ${meta.caption.length} 字，上限是 2,200 字`);
  }
  const hashtags = meta.caption.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  if (hashtags > MAX_HASHTAGS) {
    throw new Error(`caption 有 ${hashtags} 個標籤，上限是 30 個 hashtag`);
  }
  const mentions = meta.caption.match(/@[\w.]+/g)?.length ?? 0;
  if (mentions > MAX_MENTIONS) {
    throw new Error(`caption 標記了 ${mentions} 個帳號，上限是 20 個`);
  }
}

function checkImages(images: Buffer[]) {
  if (images.length < 2 || images.length > 20) {
    throw new Error(`輪播要 2～20 張圖，這篇有 ${images.length} 張`);
  }
  const tooBig = images.findIndex((image) => image.byteLength > MAX_IMAGE_BYTES);
  if (tooBig !== -1) throw new Error(`第 ${tooBig + 1} 張圖超過 8 MB`);
}

export async function publishPost(options: PublishOptions): Promise<void> {
  const { slug, files, log, signal } = options;
  const { meta } = await files.read(slug);
  checkMeta(meta);
  const images = await options.render();
  checkImages(images);

  log(`\n── caption（${meta.caption.length} 字）──\n${meta.caption || "（沒有寫）"}`);
  log(`\n── 第一則留言 ──\n${meta.comment || "（沒有寫）"}\n`);
  if (meta.aiGenerated) log("會向 Instagram 標示為 AI 生成\n");
  if (options.dryRun) return;

  const env = await readEnv(options.envFile);
  const instagram = createInstagram(env.INSTAGRAM_ACCESS_TOKEN, options.apiUrl, options.pollMs);
  const account = await instagram.me();
  if (!(await options.confirm(`@${account.username}`))) {
    log("取消，什麼都沒有上傳");
    return;
  }

  const temp = createTempImages(env);
  try {
    const children: string[] = [];
    for (const [index, image] of images.entries()) {
      signal.throwIfAborted();
      const url = await temp.upload(image, index);
      children.push(await instagram.createImage(account.id, url));
      log(`上傳 ${index + 1}/${images.length}`);
    }
    for (const child of children) await instagram.waitUntilReady(child, signal);
    const carousel = await instagram.createCarousel(account.id, {
      children,
      caption: meta.caption,
      aiGenerated: meta.aiGenerated,
    });
    await instagram.waitUntilReady(carousel, signal);

    signal.throwIfAborted();

    // 先寫再發：程式在發布途中被關掉，下次跑也會被擋下來
    await files.updateMeta(slug, { instagram: `pending:${carousel}` });
    const mediaId = await instagram.publish(account.id, carousel).catch(async (error: Error) => {
      // 4xx 是 Instagram 明確拒絕，確定沒發出去。逾時、斷線或 5xx 就說不準了
      if (error instanceof InstagramError && error.status < 500) {
        await files.updateMeta(slug, { instagram: "" });
        throw error;
      }
      throw new Error(`${error.message}。貼文有可能已經發出，先到 Instagram 確認再重跑`);
    });

    // 從這裡開始貼文已經公開：後面任何一步失敗都只提醒，不能丟例外讓人以為要重發
    const permalink = await instagram.permalink(mediaId).catch(() => `media:${mediaId}`);
    log(`已發布 → ${permalink}`);
    await files.updateMeta(slug, { instagram: permalink }).catch((error: Error) => {
      log(`⚠ 寫不回貼文檔案（${error.message}），請自己加上 instagram: "${permalink}"`);
    });
    if (meta.comment) {
      await instagram.comment(mediaId, meta.comment).then(
        () => log("已補上留言"),
        (error: Error) => log(`⚠ 留言沒有成功，請手動補上（${error.message}）`),
      );
    }
    // 每發一篇就重新起算 60 天。放在最後，換不了也不影響已經發出去的貼文
    await instagram
      .refreshToken()
      .then((token) => saveToken(options.envFile, token))
      .catch((error: Error) => {
        log(`⚠ token 沒有延長（${error.message}）。剛產生不到 24 小時是正常的，下次發布會再試`);
      });
  } finally {
    const left = await temp.clear();
    if (left.length > 0) log(`⚠ R2 上有圖沒刪掉，請手動刪除：${left.join("、")}`);
  }
}
