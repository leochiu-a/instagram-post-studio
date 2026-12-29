# Post Studio

把 Canva 上的 Instagram 貼文版型搬進瀏覽器：貼一份 Markdown，就能匯出 1080×1350 的 PNG。

```bash
pnpm dev       # http://localhost:3000
pnpm check     # oxfmt --check + oxlint + tsc --noEmit
pnpm test:e2e  # headless 驗證匯出結果（自己起 dev server）
```

## 貼文存在哪

一篇貼文就是 `content/posts/` 底下的一個 `.md` 檔，圖片是 `public/post-images/<檔名>/`
底下的 WebP。沒有資料庫、不用設定，`pnpm dev` 起來就能用；整個資料夾可以直接進版控。

```
content/posts/vite-plus.md          ← 這一篇的全部內容
public/post-images/vite-plus/*.webp ← 這一篇用到的圖
```

檔名在建立時由標題轉出來（中文保留），之後改標題**不會**改檔名 ——
網址與圖片資料夾都掛在它身上，重新命名等於把每一張圖的路徑弄丟。

檔案長這樣：

```md
---
title: "Vite+ 來了，前端工具鏈的全面進化"
handle: "@leo.web.dev"
topic: "前端"
theme: "dark"
created: "2026-08-30T12:00:00.000Z"
cta:
  subhead: "分享給你的朋友吧！"
  headline: "這篇貼文對你有幫助嗎？"
  stats: ["560", "204", "427", "318"]
  image: ""
---

# Vite+ 來了，前端工具鏈的全面進化

![banner](/post-images/vite-plus/2f1c….webp)

## 一個工具，取代全部
```

frontmatter 只放 Markdown 表達不了的東西：帳號、配色、結尾 CTA 頁的那幾個欄位，
以及發到 Instagram 用的 `caption`、`comment`、`instagram`、`published`（見〈發到 Instagram〉）。
**頁面本身不存** —— 讀檔時用 [`parseMarkdown`](src/lib/markdown.ts) 現算，所以不會有
「檔案寫著 A、另一份快取寫著 B」這種對不起來的狀況。

讀寫走三個 route handler（[`src/app/api/posts`](src/app/api/posts)），實作在
[`post-files.ts`](src/lib/post-files.ts)：每個函式只收 slug 或檔名、而且都先過格式檢查，
所以 request 帶什麼路徑進來都走不出上面那兩個資料夾。

編輯是**先改畫面、再延後 600ms 合併存檔**（見 [`src/lib/post-store.ts`](src/lib/post-store.ts)）：
每打一個字寫一次檔會讓 dev server 一直重讀，等 round-trip 回來才更新畫面則會卡住輸入。
分頁切到背景時會把還沒送出的編輯用 `keepalive` 補送，所以不會掉最後幾個字。

> 這是本機工具，跑的是 `next dev`。`next build` 只會收進**建置當下**已經存在的
> `public/`，所以 `pnpm start` 之後新上傳的圖不會被服務到。

## 版型來源

兩個 Canva 設計其實是同一套版型的深／淺配色，所有座標與字級都是從原稿量出來後寫進
[`src/lib/theme.ts`](src/lib/theme.ts) 的 `METRICS`：

| 元素            | 規格                                                                                  |
| --------------- | ------------------------------------------------------------------------------------- |
| 畫布            | 1080×1350（4:5），左右安全邊界 71.12                                                  |
| 頁首            | `@handle`（左）+ 主題標籤（右，重點色底），30.67px，y=143.87 — **只有封面與結尾頁有** |
| 內頁頁碼 / 標題 | 同一條線上左右對齊，58.67px bold，y=108                                               |
| 內文            | 40px / line-height 1.55 / letter-spacing -0.006em，x=73.04、寬 935.84、y=236.34       |
| 封面大標        | 88px bold / line-height 1.5，y=818                                                    |
| 封面圖片        | 寬 935.84、高度隨比例（上限 510），底邊錨在大標上方 48，不裁圖                        |
| SWIPE 膠囊      | 395.92×124.93 @ (754.77, 1261.75)，刻意超出畫布只露一角                               |
| 結尾頁          | 38.67 小標 + 78.67 大標 + 膠囊裡的四個互動 icon                                       |

配色定義在同一支檔案的 `PALETTES`，每個主題固定配一套（[`types.ts`](src/lib/types.ts) 的 `TOPIC_THEMES`），
在編輯器選主題就會一起換：

- **深色**（`dark`）：炭黑底 `#111215` 加細方格、文字 `#f4f4f6`、強調 `#fb923c`
- **淺色**（`light`）：暖紙底 `#faf8f5 → #f3efe8` 加細點、文字 `#1c1917`、強調 `#b43b0b`
- **藍框**（`blue`）：深藍框 `#1e3a8a` 裡的淺底視窗 `#f8fafc`、文字 `#0f172a`、強調 `#2563eb`

## Markdown 語法

| 寫法                 | 結果                                      |
| -------------------- | ----------------------------------------- |
| `# 標題`             | 封面                                      |
| `## 標題`            | 一張內頁，頁碼自動編號 01、02…            |
| `![版位](網址)`      | 該頁的圖片，版位是 banner / square / none |
| `- 項目`             | 項目符號                                  |
| `**粗體**`（⌘B）     | 套用強調色                                |
| `*斜體*`（⌘I）       | italic，不改顏色                          |
| `` `程式碼` ``（⌘E） | 淺色 chip                                 |

行內標記只有這三種，而且互斥：`***又粗又斜***` 版型畫不出來，所以快捷鍵是「換掉」
而不是「疊上去」。Markdown 面板是 CodeMirror（[markdown-input.tsx](src/components/markdown-input.tsx)），
除了上面那三個快捷鍵，Enter 也會自動延續 `- ` 列點。

圖片版位寫在 alt 裡。alt 本來就空著沒用，拿它裝版位就不必為了一個列舉值多開一個
frontmatter 欄位——版位跟著圖走，手動改 md 的人也看得懂。認不得的 alt（例如
`![螢幕截圖](…)`）當成 banner，不是錯誤。

結尾 CTA 頁會自動補上。兩種編輯模式是同一份資料的兩個投影：停止輸入後 Markdown 會
自動解析成頁面，逐頁的改動也會即時序列化回這份 Markdown——而那份 Markdown 就是磁碟上
那個檔案的正文。

## 匯出

用 [modern-screenshot](https://github.com/qq15725/modern-screenshot) 直接把 DOM 畫成 PNG，
所以版型元件永遠以 1080×1350 的真實尺寸渲染，預覽的縮放交給外層 `transform`。

- 圖片請**上傳本機檔案**，會轉成 WebP 寫進 `public/post-images/`，欄位存的是相對路徑。
  同源所以匯出讀得到；貼上其他站的網址則可能因 CORS 失敗。
- 瀏覽器要有真實使用者點擊才會存檔，程式化觸發的下載會被丟掉。

## 發到 Instagram

```bash
pnpm publish-ig <slug> --dry-run   # 只輸出 JPEG 到 renders/instagram/<slug>/，印出 caption 與留言
pnpm publish-ig <slug>             # 看過預覽、輸入 y 之後才會上傳並公開發布
pnpm publish-ig <slug> --at 18:00  # 現在看預覽、輸入 y，等到 18:00 才上傳發布（也可寫 "2026-12-19 18:00"）
```

定時發布靠這個指令一直開著等：終端機別關、別蓋上筆電（等待時會擋住閒置休眠，蓋上螢幕還是會睡）。
時間到才開始上傳，實際上線大約晚 1～2 分鐘。等待中按 Ctrl+C 取消；等待期間改了 caption、留言或 AI 標示，
或貼文已經用別的方式發過，時間到就不會發。

要先開著 dev server（port 3210）。金鑰放 `.env.local`，欄位與取得方式看
[`.env.example`](.env.example)。內文寫在 frontmatter 的 `caption`（也可以在編輯器的「發布」面板改），`comment` 會在發布後
自動補成第一則留言；`aiGenerated: true` 會向 Instagram 標示有 AI 生成的圖；`instagram` 與 `published` 是發布後
自動寫回的網址與時間；`scheduled` 是預計發布的時間，標在清單的封面上（沒填的標「未排」），可以在「發布」面板填，用 `--at` 也會寫進去，
只有 `--at` 會真的定時發。手動發的就在「發布」面板自己填；任一個有值就不會再發一次，清單上也會標成「已發布」。
檔案被指令或 Claude 改了，開著的 studio 會自己更新，不用重新整理。

Instagram 只收公開網址的圖，所以圖片會先放上 Cloudflare R2，發布完就刪。

## Threads

左側選單的 Threads 有五頁：

- **今天** `/threads`：每天的任務，發 1 篇、回 5 則別人的貼文、回 3 則自己的留言，做完自動記下來。也看得到最近 7 天有沒有做滿、追蹤數，以及正在跑的實驗。
- **回文** `/threads/replies`：可以回的貼文和自己貼文底下的留言。挑一則點開，改好草稿按「複製並打開」自己貼上，或是跳過。
- **貼文排程** `/threads/posts`：寫好的貼文照時間排，時間到了會標出來。不會自動發。發完 Threads 後按「帶到 X」，X 的發文視窗會填好同一篇文字，圖片要自己加。
- **成效** `/threads/results`：每篇帶來多少瀏覽、檔案點擊與追蹤，哪幾篇爆了還沒寫後續，以及做過的實驗有沒有用。
- **同行** `/threads/peers`：主題相近的帳號怎麼發文、哪幾篇值得看，以及你跟他們的差別。

跟 Claude 說「幫我找可以回的 Threads」或「下一篇 Threads 寫什麼」就會準備好，流程在
[`threads-growth` skill](.claude/skills/threads-growth/SKILL.md)。

Threads 的 API 沒有單篇的追蹤數，所以數字是請 Claude 從洞察頁讀的：說「更新 Threads 成效」。
同行則說「更新同行」。

```bash
pnpm threads-suggest <today.json>   # 換一批回文建議、加進貼文排程，處理過的不會再出現
pnpm threads-peers <peers.json>     # 換成這次看同行的結果
pnpm threads-followers <followers.json>   # 併進每天的總追蹤數
pnpm threads-experiment <experiment.json> # 開始一個實驗，一次只能跑一個
pnpm threads-sync <snapshot.json>   # 併進收來的一批成效，並印出檔案點擊率的變化
```

洞察頁大約 12 天後就不再顯示檔案點擊與追蹤，那時會沿用上次收到的值，點擊率也用當時的瀏覽數算。
建議、排程、成效、追蹤數、實驗與同行都在 `content/threads/`，只留在本機、不進版控。

## Reels

除了 1080×1350 的貼文，也能做 1080×1920 的 Reels 短片。左側選單的 Reels（`/reels`）列出所有影片，
點進去是可以播放、拖時間軸、換配色的預覽（`/reel/<id>`）。

```bash
pnpm dev -p 3210        # 輸出要用開著的 dev server
pnpm reel css-subgrid                 # → renders/css-subgrid-dark.mp4（reel 預設的配色）
pnpm reel css-subgrid --theme light   # → renders/css-subgrid-light.mp4
pnpm reel css-subgrid --stills 3,15   # 只截定格 → renders/css-subgrid-dark-stills/
```

Reels 是手寫的動畫腳本，沒辦法像貼文一樣從 Markdown 產生，所以一支就是
[`src/reels/`](src/reels) 底下的一個資料夾，再到 [`src/reels/index.ts`](src/reels/index.ts) 註冊：

- `Scene`：一次畫出所有會出現的元素。大標用 [`Caption`](src/components/reel-parts.tsx)
  （跟貼文同一套 `**粗體**`／`` `程式碼` `` 標記），結尾直接沿用貼文的 `CtaBody`。
- `build`：在字型載入後量真實的 DOM，再用 [`Timeline`](src/lib/reel/timeline.ts) 排進出場。
  每一格都是時間 t 的純函數，所以預覽能任意拖、輸出時逐格截圖結果也一樣。
- `music`：鼓組全開的時間點與音效 cue。曲子本身由
  [`src/lib/reel/music.ts`](src/lib/reel/music.ts) 即時合成，沒有版權問題；預覽頁與輸出共用同一份，預覽聽到的就是輸出的配樂。

版位、字體、行內標記、結尾 CTA 跟貼文共用；顏色是 [`theme.ts`](src/lib/theme.ts) 裡另外的 `REEL_THEMES`
—— 影片是被滑過去的，要靠顏色分出對錯與品牌，貼文只有一個重點色不夠用。深色是近黑底 + 紫色品牌，淺色是
[Catppuccin Latte](https://github.com/catppuccin/palette)，藍框是深藍外框裡的淺底視窗。配色以 CSS 變數交給場景，
所以同一支 reel 三套都能輸出。

輸出腳本（[`scripts/render-reel.mjs`](scripts/render-reel.mjs)）透過 Playwright 開本機的
Google Chrome（`channel: "chrome"`），逐格截圖後交給 ffmpeg 壓片，所以需要裝好 Chrome 與 ffmpeg。

## 驗證

`pnpm test:e2e` 用 Playwright 在 headless Chromium 裡跑完整流程，不會碰到你平常用的瀏覽器，
也不會彈出系統的存檔對話框（Playwright 自己接下 download 事件）。

測試會直接在 `content/posts/` 建檔案，而那裡通常也躺著你真正在寫的貼文，所以**絕對不清空
整個資料夾**：每個 test 用自己的專屬 tag、收尾只刪檔名或標題帶著那個 tag 的檔案
（見 [`tests/posts.ts`](tests/posts.ts)）——也因此測試不能假設「清單上只有我這一篇」。

驗的東西：

- 四種頁型的圖片都落在量出來的版位上，且不越過 SWIPE 膠囊（結尾頁沒有膠囊，不套這條）
- 程式碼 chip 的底色、文字色、圓角正確，且沒有撐開行高
- 編輯後重新整理，內容還在（真的落到 `.md` 檔裡，不是只活在記憶體）
- 匯出的 ZIP 有五張 1080×1350 的 PNG，並直接對 PNG **取樣像素**確認 chip 與圖片
  真的被畫進去了 —— 光看預覽的 DOM 不足以證明 modern-screenshot 有正確處理

取樣座標是從 DOM 量出來後換算成畫布座標，不是寫死的數字，版型調動時不需要跟著改。

測試跑在 dev server 上，所以剛改完原始碼馬上跑可能會撞到 HMR 還沒重編；重跑一次就好。

## 工具鏈

oxlint + oxfmt（取代 ESLint / Prettier），透過 husky + lint-staged 在 commit 前跑。
