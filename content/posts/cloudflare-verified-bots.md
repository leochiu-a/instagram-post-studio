---
title: "Cloudflare Verified Bots"
handle: "@leo.web.dev"
topic: "3 min ago"
theme: "dark"
created: "2026-11-24T12:00:00.000Z"
instagram: "https://www.instagram.com/p/DgRYuZ5I9na/"
published: "2026-11-28T04:22:27.000Z"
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

# Cloudflare Verified Bots 是什麼？

![](/post-images/cloudflare-verified-bots/cover.webp)

## 冒牌 Googlebot

![](/post-images/cloudflare-verified-bots/fake-googlebot.webp)

很多網站為了讓 Google 索引，會直接放行 `User-Agent` 帶 Googlebot 的請求，但這個欄位其實誰都能偽造，光靠 `robots.txt` 也無法擋住。

Cloudflare 的 Managed Rules 內建了 Fake Google Bot 規則，專抓 `User-Agent` 宣稱是 Googlebot，但 IP 來源卻驗不過的假爬蟲。

## 怎麼驗身分？

![](/post-images/cloudflare-verified-bots/verify-flow.webp)

Cloudflare 有提供 Verified Bot 名單，Googlebot 就在名單上。所有的爬蟲業者都能申請加入，只要能說清楚用途、誰會用。Cloudflare 會用公開的 IP 清單、反向 DNS 或請求簽章確認身分。

通過認證後，爬蟲得遵守 `robots.txt`、控制抓取頻率，也不能攻擊網站。同一個組織屢次違規，Cloudflare 可能取消旗下所有 bot 的認證。

## 爬蟲怎麼分類？

Cloudflare 把名單上的 bot 分成 17 類，Googlebot 屬於 Search Engine Crawler，你在 Slack 或 Discord 貼連結時，來抓預覽的 bot 屬於 Page Preview。

寫 Cloudflare 防火牆（WAF）規則時，可以用這些分類當條件。

不在名單上的請求，Cloudflare 會用機器學習打一個 bot score，1 到 99 分，越低越像機器人，低於 30 分通常就是 bot。完整分數要 Enterprise 加購 Bot Management 才看得到。

## 三種 AI 爬蟲

AI bots 可以分成三個種類，先看看他們分別是用來做什麼：

- AI Crawler：像 `GPTBot`，大規模抓取、建立底層知識庫。頻率高，會消耗較多伺服器頻寬，且資料會被內化進模型。
- AI Assistant：像 `ChatGPT-User`，當使用者貼上網址請 AI 總結，或啟用工具查詢時才會造訪，不會進行全站無差別掃描。
- AI Search：像 `OAI-SearchBot`（OpenAI），建立即時搜尋結果與引用連結。類似傳統搜尋引擎，抓取內容是為了在 AI 回答時附上「資料來源連結」。

## 用 WAF 擋 AI 訓練爬蟲

![](/post-images/cloudflare-verified-bots/waf-category.webp)

現在 Cloudflare 各方案都能決定要不要放行 AI Crawler。

只要在 WAF 的 Custom Rules 新增規則，條件填 `cf.verified_bot_category eq "AI Crawler"`，動作選 Block。

這條規則只阻擋 AI 訓練的爬蟲，Googlebot 不在這個分類，還是進得來網站。
