---
name: ig-diagram
description: 幫 IG Post Studio 的貼文畫架構圖、流程圖、對照圖（白框深線、橘色強調的那套風格），用 HTML 寫、pnpm diagram 輸出成 WebP 放進貼文。當使用者要在貼文裡加插圖、架構圖、流程圖、示意圖，說「這頁補一張圖」「每家公司畫一張架構圖」「圖的字太小／太大」「把圖框起來」「圖改成英文」，或要修改既有貼文的圖時使用。只管圖；貼文文案與行數預算看 ig-post skill。
---

# IG 貼文架構圖

一篇貼文的圖全部寫在 `content/diagrams/<slug>.html`，每個
`<div class="fig" id="…">` 是一張圖，id 就是檔名。共用元件在
[`content/diagrams/_kit.css`](../../../content/diagrams/_kit.css)，先讀它再畫。
現成的完整範例是 `content/diagrams/後台-mcp-的工具太多了.html`（8 張：
格子塞滿、步驟流程、讀寫兩條路、依風險分岔、分組開關、程式碼框、長條對照）。

```bash
pnpm diagram <slug>               # 全部重新輸出
pnpm diagram <slug> --only a,b    # 只輸出這幾張
```

輸出到 `public/post-images/<slug>/<id>.webp`（貼文引用的檔案），預覽 PNG 在
`renders/diagrams/<slug>/<id>.png`（不進版控）。不需要 dev server。
**每次輸出後都用 Read 看預覽 PNG**——腳本只抓得到「超出邊界」「文字被截斷」，
抓不到箭頭被擠不見、順序畫反、留白太多。

## 什麼時候畫

一張圖要能取代一段文字：架構（誰呼叫誰）、流程（A → B → C）、對照（前後、
讀寫、有沒有）。純裝飾不畫。放圖的頁，內文要能縮——圖會吃掉行數預算。

## 尺寸與字級

- `.fig` 寬 **1872px**，是內頁內容區 936px 的 2 倍。圖上所有尺寸 ÷2 才是貼文上的大小。
- 高度自由，通常 **480～700**（貼文上 240～350）。內頁的圖接在內文下方、
  滿寬、高度照比例（`slide-card.tsx` 的 `ContentArea`），內文剩下
  `963.66 − 48 − 高÷2` px，一行 62。
- 字級：標題 `.lbl` 72、膠囊 `.pill` 64（`.sm` 56）、說明 `.note` 60、
  程式碼 48 → 貼文上 24～36px，內文是 40。**圖上的字要比內文小一點**：
  88 以上會搶內文（使用者說過「太大」），56 以下在 iPhone 上看不清（說過「太小」）。

## 風格規則（都是使用者改過的）

- **整張圖框起來**：標題 `.lbl` 在框上方，主體放進 `.frame`（白底深框圓角）。
  一篇裡所有圖用同一種框，連續滑過去才一致。
- **顏色只有三種意思**：深色 = 一般步驟；`.pill.or` 橘框 = 自動、安全；
  `.pill.fill` 橘底 = 要人介入；`.pill.dark` = 最危險。`.dash` / `.ghost` = 還沒載入。
- **流程與工具名用英文**（`search → describe → execute`），等寬字膠囊。
  中文用在標題和說明字。
- **不寫精確數字**，寫大概（「少一半以上」）——圖看的是比例，精確值放文章。
- **順序要對**：`execute → approve` 會被讀成「先執行才核准」，寫入要畫成
  `draft → approve`，讀取直接停在 `execute`。

## 畫完要檢查

1. `pnpm diagram <slug>` 沒有印 ⚠（有的話 exit code 是 2）。
2. Read 每張預覽 PNG：箭頭都看得到、膠囊沒有擠出框、下方沒有一大塊空白
   （有就把 `.fig` 的 height 調小）。
3. 圖插進貼文：`![banner](/post-images/<slug>/<id>.webp)` 放在該頁 `##` 下面
   （寫在哪都一樣，版型固定排在內文下方）。
4. 照 ig-post skill 的量測腳本量那一頁，`over` 要是 0；超出就刪字或把圖調矮。

## 深色貼文

背景是透明的，`.lbl` 會跟著貼文 frontmatter 的 `theme` 換成白字。其他顏色不變，
所以深色貼文的圖，內容都要放在 `.frame` 裡（白底上），不要直接畫在背景上。

## 新元件

這篇才用到的元件寫在該篇 HTML 的 `<style>`；第二篇也要用時再搬進 `_kit.css`。
重複的格子用 `data-fill="44:card"`（數量:class），不要手寫幾十個 div。
