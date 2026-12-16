---
title: "Next.js 裡面可以寫 Go 了"
handle: "@leo.web.dev"
timestamp: "3 min ago"
theme: "light"
created: "2026-12-16T12:00:00.000Z"
caption: |-
  很多團隊拿 Next.js 當 BFF（Backend for Frontend），裡面常有一兩段特別吃 CPU。想換成 Go 來寫，以前得多養一個服務，build 和部署也要另外弄一套。

  Next.js 16.5 多了實驗性的 route.go，檔案丟進 app/ 就能用 Go 寫 BFF，其他頁面照樣是 TypeScript。官方測 200 個請求，累計 CPU 時間從 23.4 秒降到 4.5 秒。不過公告沒說測的是什麼工作、用什麼機器，數字先參考就好。

  它還在實驗階段，正式環境先別急著搬。

  proxy.go 怎麼寫，這篇沒有細講，想看的話公告連結在留言。

  你的 BFF 裡有哪一段會想先改成 Go？

  #nextjs #golang #typescript #webdev #前端開發 #後端開發 #網頁開發
comment: |-
  官方公告：https://nextjs.org/blog/native-languages-in-nextjs
aiGenerated: true
instagram: "https://www.instagram.com/p/DhAiSEsGFch/"
published: "2026-12-16T11:50:00.000Z"
cta:
  subhead: "分享給你的朋友吧！"
  headline: "這篇貼文對你有幫助嗎？"
  stats:
    - "560"
    - "204"
    - "427"
    - "318"
  image: ""
---

# Next.js 可以寫 Go 了

![](/post-images/nextjs-裡面可以寫-go-了/cover.webp)

## 為了一支 API 多開一個服務

很多團隊會把 Next.js 當成 BFF（Backend for Frontend），用 TypeScript 寫幾支 API 給前端用。但有些 API 特別吃效能，像高流量的 webhook、串流代理，或很吃 CPU 的資料處理。

這幾支改用編譯語言寫會更快或更省，代價是要多維護一個服務，build、路由和部署都得另外設定一套，團隊每個人還要在兩種語言之間切換。

## route.go

Next.js 16.5 在 12/2 推出實驗性的 `route.go`。

檔案放在 `app/` 底下任何位置都可以，路由規則跟 `route.ts` 一樣，`GET`、`POST` 直接寫成 function。它用的是 Go 標準函式庫的 `net/http`，不用再裝框架。

`next build` 會把所有 Go 路由編成一個執行檔，所以正式環境不用裝 Go。頁面和原本的 API 照樣用 TypeScript 寫，跑在 Node.js 上。

## 23.4 秒變 4.5 秒

官方拿一個正式環境的工作負載測了 200 個請求，累計 CPU 時間從 `route.ts` 的 23.412 秒，降到 `route.go` 的 4.546 秒，少了 81%。

公告沒有寫測的是什麼 API、用什麼機器，自己的專案能省多少還是要實測。

## 為什麼是現在？

Vercel 上由 coding agent 帶動的部署，2026 年初只占 3%，到 11 月已經是 60%。

官方認為有 agent 幫忙寫和維護 Go，多用一種語言的成本低了很多，剩下的阻力主要是基礎設施，也就是那個得另外開的服務。

## 為什麼先選 Go？

官方列了四個理由，第一個是編譯夠快，用 `next dev` 開發時改完很快就能看到結果。

再來是標準函式庫的 `net/http` 很穩定，開發者和 coding agent 都熟，寫 API 不用另外挑框架。

Go 還能把所有路由編成一個執行檔，不需要額外的執行環境，放進 `next start` 或 `output: 'standalone'` 都很順。

最後是網路處理的表現和低記憶體用量，除了寫 API，也適合拿來做正式環境的 server。

## 先別急著搬

`route.go` 還在實驗階段，要先在 `next.config.ts` 打開 `experimental.goRoutes`，另外還有幾個限制：

- 開發和 build 的機器要裝 Go 1.24 以上
- 只支援 Turbopack，不能用 Webpack
- 每次請求都動態執行，不支援 ISR 和靜態匯出
- React 渲染和 Server Actions 還是跑在 Node.js

## next start 也要改用 Go

Go 路由前面如果還有一個 Node.js server，每個請求都得先經過它，所以 Next.js 正在用 Go 重寫 `next start`。第一階段先讓 `route.go` 的請求直接進 Go，早期測試的每秒請求數從 5,956 變成 25,818。

最後的目標是路由、靜態檔案、ISR 和快取都交給 Go，到時候自架的人就算沒寫 Go，也能降低 server 的負擔。

同一版還多了 `proxy.go`，之後也打算支援 Rust，官方公告的連結放在留言區。
