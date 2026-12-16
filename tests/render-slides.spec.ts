import { expect, test } from "./posts";
import { COVER_IMAGE, CTA_IMAGE, SLIDES } from "./fixture";
import { canvasRect, hexToRgb, isClose, samplePixels } from "./helpers";
import { renderSlides } from "../scripts/render-slides";

test("每頁輸出成 1080×1350 的 JPEG，圖片有畫進去", async ({ page, app, baseURL }) => {
  const { id, slides } = await app.seed();
  const images = await renderSlides(id, baseURL!);
  expect(images).toHaveLength(slides.length);

  for (const image of images) {
    // JPEG 的開頭固定是 FF D8 FF
    expect(image.subarray(0, 3).toString("hex")).toBe("ffd8ff");
    expect(image.byteLength).toBeLessThan(8 * 1024 * 1024);
    const size = await page.evaluate(async (base64) => {
      const picture = new Image();
      picture.src = `data:image/jpeg;base64,${base64}`;
      await picture.decode();
      return { width: picture.naturalWidth, height: picture.naturalHeight };
    }, image.toString("base64"));
    expect(size).toEqual({ width: 1080, height: 1350 });
  }

  await page.goto(`/post/${id}`);
  await expect(page.locator(`[data-slide-id="${SLIDES[0].id}"]`)).toBeVisible();
  const cover = (await canvasRect(page, SLIDES[0].id, "img"))!;
  const [pixel] = await samplePixels(page, images[0], [
    [Math.round(cover.left + cover.width / 2), Math.round(cover.top + cover.height / 2)],
  ]);
  expect(isClose(pixel, hexToRgb(COVER_IMAGE))).toBe(true);

  // 最後一張是結尾頁，順序沒有亂掉
  const last = SLIDES.length - 1;
  const cta = (await canvasRect(page, SLIDES[last].id, "img"))!;
  const [ctaPixel] = await samplePixels(page, images[last], [
    [Math.round(cta.left + cta.width / 2), Math.round(cta.top + cta.height / 2)],
  ]);
  expect(isClose(ctaPixel, hexToRgb(CTA_IMAGE))).toBe(true);
});
