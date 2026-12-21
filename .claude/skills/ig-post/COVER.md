# 封面插圖：用 Chrome 的 Gemini 生圖

封面插圖一律在使用者 Chrome 裡的 Gemini（`gemini.google.com/app`）生，
不用 Figma 的 `generate_image`（會扣 credits）。

## 畫風基準

生之前先 Read 一張同欄位的既有封面當基準，**最像的是
`public/post-images/扣庫存為什麼要加鎖/cover.webp`**。生完要逐條對：

| 項目 | 要的樣子                                               | 第一次常見的偏差                       |
| ---- | ------------------------------------------------------ | -------------------------------------- |
| 線條 | 粗、粗細均勻的深色描邊，像貼紙圖示                     | 細線、手繪抖動感                       |
| 配色 | 只有橘、淺灰、米白＋深藍黑描邊                         | 木頭棕、膚色、其他顏色                 |
| 密度 | 2～3 個大物件，大量留白                                | 二十幾個小物件、一群小人，縮成格子會糊 |
| 角色 | Q 版：大圓頭、短手腳、白臉、點點眼、蓬鬆捲髮（灰或橘） | 寫實比例；或反過來變成光頭             |

不到位就**在同一個對話裡請 Gemini 改**（保留構圖，只改差的那幾條），
比重開一個 prompt 穩。

## Prompt 骨架

```
Generate an image: Wide 2:1 horizontal flat vector icon-style illustration with only
THREE large elements and lots of empty space. <左：角色在做什麼> <中：主物件>
<右：第二個角色或結果>. Characters are chibi (big round head, short arms and legs,
white skin, simple dot eyes, thick fluffy cartoon hair, one light gray hair, one orange hair).
Style: very thick uniform dark navy outlines (same stroke width everywhere), clean
geometric shapes, flat fills, no texture, no sketchy lines, no shading, no gradients.
Strict palette: orange #F26B21, light gray #C9D1DA, off-white #F7F5F0, dark navy outline
#1F2433, no other colors (no brown, no skin tones). Plain pure white background.
Absolutely no text, letters, numbers, or logos.
```

深色主題（`dark`）再補 `thick white die-cut sticker outline`（見 COPY.md〈配圖建議〉）。

Gemini 的輸入框要先點一下拿到 focus 再打字，不然字會打到頁面上。生一張約 20～30 秒。

## 去背、裁邊、帶回專案

Gemini 頁面的 CSP 擋掉對 `localhost` 的 fetch，`javascript_tool` 回傳 base64 也會被擋，
**唯一的路是在頁面觸發下載**。下載前要先問使用者（檔名、大小、來源）。

在 Gemini 分頁用 `javascript_tool` 跑：取最後一張 `naturalWidth > 2000` 的圖，縮到寬 1872，
從四邊 flood-fill 把近白（RGB 都 > 235）的像素設成透明 —— 只清跟外框連通的白，
衣服、卡片內部的米白不會被挖掉 —— 再裁到內容邊界留 8px，轉 WebP（0.9）。

```js
const imgs = [...document.querySelectorAll("img")].filter((i) => i.naturalWidth > 2000);
const img = imgs.at(-1);
const W = 1872,
  H = Math.round((img.naturalHeight * W) / img.naturalWidth);
const c = document.createElement("canvas");
c.width = W;
c.height = H;
const x = c.getContext("2d");
x.drawImage(img, 0, 0, W, H);
const d = x.getImageData(0, 0, W, H),
  p = d.data,
  white = (i) => p[i] > 235 && p[i + 1] > 235 && p[i + 2] > 235;
const seen = new Uint8Array(W * H),
  st = [];
for (let X = 0; X < W; X++) st.push(X, (H - 1) * W + X);
for (let Y = 0; Y < H; Y++) st.push(Y * W, Y * W + W - 1);
while (st.length) {
  const k = st.pop();
  if (seen[k]) continue;
  seen[k] = 1;
  if (!white(k * 4)) continue;
  p[k * 4 + 3] = 0;
  const X = k % W,
    Y = (k / W) | 0;
  if (X > 0) st.push(k - 1);
  if (X < W - 1) st.push(k + 1);
  if (Y > 0) st.push(k - W);
  if (Y < H - 1) st.push(k + W);
}
x.putImageData(d, 0, 0);
let a = W,
  b = H,
  e = 0,
  f = 0;
for (let Y = 0; Y < H; Y++)
  for (let X = 0; X < W; X++)
    if (p[(Y * W + X) * 4 + 3]) {
      a = Math.min(a, X);
      e = Math.max(e, X);
      b = Math.min(b, Y);
      f = Math.max(f, Y);
    }
const pad = 8,
  cw = e - a + 1 + pad * 2,
  ch = f - b + 1 + pad * 2,
  c2 = document.createElement("canvas");
c2.width = cw;
c2.height = ch;
c2.getContext("2d").drawImage(c, a - pad, b - pad, cw, ch, 0, 0, cw, ch);
window.__blob = await new Promise((r) => c2.toBlob(r, "image/webp", 0.9));
({ cw, ch, size: window.__blob.size });
```

使用者同意後再下載：

```js
const l = document.createElement("a");
l.href = URL.createObjectURL(window.__blob);
l.download = "<slug>-cover.webp";
l.click();
```

然後：

```bash
mv ~/Downloads/<slug>-cover.webp "public/post-images/<slug>/cover.webp"
```

正文在 `# 大標` 下面一行寫 `![](/post-images/<slug>/cover.webp)`。

## 收尾

- 在 studio（`/post/<slug>`）看封面那一頁，跟基準封面並排確認。
- 關掉自己開的 Gemini 分頁。
