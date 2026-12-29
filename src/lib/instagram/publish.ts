import type { PostFileMeta } from "../post-file";
import type { createPostFiles } from "../post-files";
import { MAX_CAPTION, publishState } from "../publication";
import { readEnv } from "./env";
import { createInstagram, InstagramError } from "./graph";
import { createTempImages } from "./r2";
import { formatAt, waitUntil } from "../schedule";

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
  /** 確認後等到這個時間才上傳與發布；沒給就馬上發 */
  at?: Date;
}

const MAX_HASHTAGS = 30;
const MAX_MENTIONS = 20;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** 輸出圖片之前就能擋的，先擋，不用等瀏覽器跑完 */
function checkMeta(meta: PostFileMeta) {
  const state = publishState(meta);
  if (state === "pending") {
    throw new Error(
      "上次發布沒有等到結果，先到 Instagram 確認。沒有發出去的話，刪掉檔案裡的 instagram 欄位再重跑",
    );
  }
  if (state === "published") {
    throw new Error(
      `這篇已經發布過：${meta.instagram || meta.published}。真的要重發，先刪掉檔案裡的 instagram 與 published 欄位`,
    );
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

/** 等待前後要一樣的欄位：預覽給使用者看過的內容 */
const previewed = (m: PostFileMeta) => [m.caption, m.comment, m.aiGenerated].join("\0");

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
  const account = await instagram.account();
  if (!(await options.confirm(`@${account.username}`))) {
    log("取消，什麼都沒有上傳");
    return;
  }
  if (options.at) {
    if (options.at.getTime() <= Date.now()) throw new Error("確認時已經超過指定的時間，沒有發布");
    // 清單上看得到這篇排了什麼時候
    await files.updateMeta(slug, { scheduled: options.at.toISOString() });
    log(`將在 ${formatAt(options.at)} 發布，終端機開著別關，Ctrl+C 取消`);
    await waitUntil(options.at, signal).catch(async (reason: Error) => {
      // 取消了就不會在那時候發，換回原本填的
      await files.updateMeta(slug, { scheduled: meta.scheduled });
      throw reason;
    });
    // 等的這段時間可能已經用別的方式發過，或改了內容：只發使用者看過的那一版
    const latest = (await files.read(slug)).meta;
    checkMeta(latest);
    if (previewed(latest) !== previewed(meta)) {
      throw new Error(
        "等待期間 caption、留言或 AI 標示改過了，沒有發布。重跑一次，看過新的預覽再確認",
      );
    }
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

    const published = new Date().toISOString();
    // 從這裡開始貼文已經公開：後面任何一步失敗都只提醒，不能丟例外讓人以為要重發
    const permalink = await instagram.permalink(mediaId).catch(() => `media:${mediaId}`);
    log(`已發布 → ${permalink}`);
    await files.updateMeta(slug, { instagram: permalink, published }).catch((error: Error) => {
      log(`⚠ 寫不回貼文檔案（${error.message}），請自己加上 instagram: "${permalink}"`);
    });
    if (meta.comment) {
      await instagram.comment(mediaId, meta.comment).then(
        () => log("已補上留言"),
        (error: Error) => log(`⚠ 留言沒有成功，請手動補上（${error.message}）`),
      );
    }
  } finally {
    const left = await temp.clear();
    if (left.length > 0) log(`⚠ R2 上有圖沒刪掉，請手動刪除：${left.join("、")}`);
  }
}
