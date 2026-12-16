// 把一篇貼文的每一頁輸出成 JPEG。按的就是 studio 那顆「匯出全部（ZIP）」，
// 所以跟手動匯出的是同一份畫面，這裡只多做 PNG → JPEG（Instagram 只收 JPEG）。
// 用本機裝好的 Google Chrome（channel: "chrome"），全新的 profile。
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import JSZip from "jszip";

const JPEG_QUALITY = 0.95;

export async function renderSlides(slug: string, studioUrl: string): Promise<Buffer[]> {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(`${studioUrl}/post/${encodeURIComponent(slug)}`);
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByRole("button", { name: "匯出全部（ZIP）" }).click();
    const zip = await JSZip.loadAsync(await readFile(await (await download).path()));

    const images: Buffer[] = [];
    for (const name of Object.keys(zip.files).toSorted()) {
      const jpeg = await page.evaluate(
        async ({ png, quality }) => {
          const image = new Image();
          image.src = `data:image/png;base64,${png}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          canvas.getContext("2d")!.drawImage(image, 0, 0);
          return canvas.toDataURL("image/jpeg", quality).split(",")[1];
        },
        { png: await zip.files[name].async("base64"), quality: JPEG_QUALITY },
      );
      images.push(Buffer.from(jpeg, "base64"));
    }
    return images;
  } finally {
    await browser.close();
  }
}
