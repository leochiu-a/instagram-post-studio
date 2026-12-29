---
title: "Cloudflare 要把網站動態分享給 AI"
handle: "@leo.web.dev"
topic: "AI 開發"
theme: "light"
created: "2026-12-23T11:00:00.000Z"
caption: |-
  網站用 Cloudflare 的話，1/15 起會多一個預設開啟的設定，把你有哪些頁面、最近有沒有改過，分享給搜尋和 AI 服務。

  頁面內容和訪客的 IP 不會給出去。但有些頁面只靠「沒人知道網址」在保護，像是給客戶看的預覽連結，網址就可能跟著被分享。

  我把設定文件看完，發現公告沒提到一件事：robots.txt 寫給所有爬蟲的 Disallow，Cloudflare 自己的檢查程式不會理會。

  這篇整理了會分享什麼、哪些網站可以留著、哪些建議先關。既有網站在 1/15 前關掉，就什麼都不會送出去。

  你會留著還是關掉？

  #Cloudflare #AI搜尋 #SEO #GEO #網站經營 #軟體工程師 #webdev
comment: |-
  資料來源
  Cloudflare 公告：https://blog.cloudflare.com/ai-discovery/
  設定文件：https://developers.cloudflare.com/agent-readiness/features/page-insights/
  和 OpenAI 的試行結果：https://blog.cloudflare.com/cloudflare-openai-discovery-agentic-web/
aiGenerated: true
scheduled: "2027-01-04T10:00:00.000Z"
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

# Cloudflare 要把網站動態分享給 AI，要關嗎？

![](/post-images/cloudflare-要把網站動態分享給-ai/cover.webp)

## 1/15 起預設開啟

網站用 Cloudflare 的話，不管哪個方案，1/15 起都會把網站動態分享給搜尋和 AI 服務。12/8 之後才加入的新網站，一開始就是開著的。

這個設定叫 Share site and page insights。既有網站在 1/15 前關掉，就什麼都不會送出去。之後才關，**已經送出去的收不回來**。

## 為什麼要做這個

爬蟲大多是跟著連結找頁面，很少被連結的頁面就容易漏掉。Cloudflare 看得到經過自己網路的請求，所以知道這些頁面存在。

它和 OpenAI 從 2026 年 7 月開始試行，只用了大約 1% 網路的資料，OpenAI 就**多索引了數億個頁面**。

## 分享了什麼

![](/post-images/cloudflare-要把網站動態分享給-ai/shared-or-not.webp)

頁面上的文字、圖片和檔案不會給出去，流量也是加總後的數字，例如某一頁一天大約有 2,000 次請求、大多來自德國。

不過要判斷頁面有沒有改過，Cloudflare 自己會去抓頁面內容來處理，需要時還會跑 JavaScript。

## 沒公開的網址也可能被分享

有些頁面只靠「沒人知道網址」在保護，像是給客戶看的預覽連結。只要有人打開過，Cloudflare 就可能看到這個網址。

網址的 query string 會先拿掉，重設密碼、取消訂閱這類連結也會濾掉，但文件寫明**只是盡力過濾**，不保證每個都抓得到。

## robots.txt 不一定擋得住

![](/post-images/cloudflare-要把網站動態分享給-ai/robots-txt.webp)

Cloudflare 會派 `Cloudflare-Verifier` 檢查頁面打不打得開。robots.txt 寫給所有爬蟲的 `Disallow`，**它不會理會**，要指名或用 WAF 擋才有用。

其他爬蟲不受影響，你原本的封鎖規則照樣有效。

## 總結

部落格、商品頁、文件這類想被找到的公開網站，可以**留著**。但官方也說，不保證會被收錄或帶來流量。

測試站、內部工具、靠隱藏網址分享的頁面，先**關掉**，再加上登入。關掉只是不再分享，不會擋爬蟲。

設定在 dashboard 的 Agent Readiness → Overview，每個網域要分開設定。
