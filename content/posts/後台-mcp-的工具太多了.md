---
title: "後台 MCP 的工具太多了"
handle: "@leo.web.dev"
topic: "3 min ago"
theme: "light"
created: "2026-11-19T12:00:00.000Z"
instagram: "https://www.instagram.com/p/Df9uIpRI0nD/"
published: "2026-11-20T13:04:43.000Z"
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

# 怎麼設計一個擁有數百個 tools 的 MCP 架構？

![banner](/post-images/後台-mcp-的工具太多了/cover.webp)

## MCP tools 破百之後怎麼處理

![banner](/post-images/後台-mcp-的工具太多了/context-packed.webp)

一個後台有訂單、商品、會員、財務好幾塊，每一塊又有查詢、修改和批次操作，全部做成 MCP 工具，很快就破百支。

如果把全部的 tools schema 一起塞進 model 的 context，數量一多就佔掉一大塊 context，model 也比較容易選錯工具。

## Stripe

![banner](/post-images/後台-mcp-的工具太多了/arch-stripe.webp)

Stripe 用四支工具包了上百個 API：

- `stripe_api_search` 用關鍵字找 API
- `stripe_api_details` 拿呼叫的參數說明
- `stripe_api_read` 執行 `GET`
- `stripe_api_write` 執行 `POST`、`DELETE` 等

讀取可以讓 agent 自動執行，寫入則需要授權，像建立退款就要人到 Dashboard 按確認。

## Atlassian

![banner](/post-images/後台-mcp-的工具太多了/arch-atlassian.webp)

Atlassian 只常駐常用的工具，其他工具先用 `discover` 以自然語言描述去找，找到後依風險分三個入口執行：

- `executeRead` 讀取
- `executeWrite` 新增、修改
- `executeDestructive` 刪除這類破壞性操作

它比 Stripe 多拆了一層，把破壞性操作也獨立出來。

## GitHub

![banner](/post-images/後台-mcp-的工具太多了/arch-github.webp)

GitHub 把工具分成 issues、PR、actions 這些 toolset。開了 dynamic toolsets 模式後，一開始只有 `list_available_toolsets`、`get_toolset_tools`、`enable_toolset` 三支，model 要用哪一組，再把整組打開。

缺點是分類的粒度比較粗，而且只有本機版能用。

## Cloudflare

![banner](/post-images/後台-mcp-的工具太多了/arch-cloudflare.webp)

Cloudflare 的 API 有 2500 多個 endpoint，MCP server 只開 `search` 和 `execute` 兩支，整份定義大約 1,000 token。

`search` 從 OpenAPI spec 找出要用的 endpoint，`execute` 讓 model 寫一段 JavaScript 在沙盒裡呼叫 API，一次可以串好幾個 API。缺點是執行入口只有一個，沒辦法依讀寫風險拆開。

## 漸進式探索

![banner](/post-images/後台-mcp-的工具太多了/on-demand-flow.webp)

四家的做法可以歸成同一種架構，少數工具常駐，其他的等 agent 要用時，才經過搜尋、看參數、執行三步拿到。

Claude Code 也用同樣的方法，接上的 MCP 工具不會一開始就全部塞進 context，model 要先用 ToolSearch 搜到，才拿得到完整的 schema。Anthropic 實測 Opus 4 開了 Tool Search 之後，選對工具的比例從 49% 提升到 **74%**。

## 我們的做法

![banner](/post-images/後台-mcp-的工具太多了/arch-ours.webp)

我們最後選擇跟 Stripe、Atlassian 一樣讀寫分開，後台查資料的次數太多，如果像 Cloudflare 共用一個 `execute`，每查一次都要按確認，會很難用。

**讀取**只留常用的工具常駐，其他的用到再搜尋。

**寫入**一定要有人審核，所以 agent 會先建立草稿，批准之後才會真的執行寫入。

## 看 log 決定常駐工具

![banner](/post-images/後台-mcp-的工具太多了/tools-list-size.webp)

可能有些人會好奇我們怎麼決定常駐的工具有哪些？

我們翻了 production 的 log 來判定哪些 tools 要進入常駐工具，發現讀取工具前 20 名就佔了將近九成的呼叫，這 20 支就留在清單上。
