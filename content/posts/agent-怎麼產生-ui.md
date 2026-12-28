---
title: "Agent 怎麼產生 UI"
handle: "@leo.web.dev"
topic: "AI 開發"
theme: "light"
created: "2026-12-18T10:00:00.000Z"
caption: |-
  叫 AI agent 訂個餐廳，如果只能純打字一題一題來回，真的慢到讓人想自己開網頁。Google 發表 A2UI 時就拿這個舉例，直接形容這樣 slow and inefficient，建議乾脆讓 agent 丟一個表單出來。

  但現在讓 agent 產生 UI 的做法分成好幾派，從前端先把元件寫好的控制型、回傳純資料 JSON 的宣告型，到直接給 HTML 放進 sandbox iframe 跑的開放型，標準正在大亂鬥。

  這篇把 CopilotKit 用的 AG-UI、Google 的 A2UI、Vercel Labs 開源的 json-render 跟 MCP Apps 排開來比，還順便拆解了 json-render 跟 A2UI 到底差在哪，以及三種做法怎麼在同一段對話裡混著用。

  不過這篇沒有細講 AG-UI 怎麼在 agent 跟前端之間傳資料。

  來源連結我放在第一則留言，有興趣可以點過去看。

  你們家的產品現在在做 AI 介面的話，會想先從哪一派開始試？

  #GenerativeUI #A2UI #MCP #AGUI #前端開發 #AI工程 #AI應用 #軟體工程
comment: |-
  LangChain 的整理：https://docs.langchain.com/oss/javascript/langchain/frontend/generative-ui-overview
  A2UI：https://a2ui.org/
  json-render：https://json-render.dev/
  MCP Apps：https://blog.modelcontextprotocol.io/posts/2025-11-21-mcp-apps/
aiGenerated: true
instagram: "https://www.instagram.com/p/DhSXXOek8yc/"
published: "2026-12-23T10:01:22.562Z"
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

# AI 產生 UI 的標準正在大⁠亂⁠鬥

![](/post-images/agent-怎麼產生-ui/cover.webp)

## 打字叫 agent 訂位有多慢

![](/post-images/agent-怎麼產生-ui/chat-vs-form.webp)

Google 發表 A2UI 的文章拿訂餐廳舉例，如果只用文字讓 agent 幫你訂位，就得一題一題來回，他們直接形容這樣是 slow and inefficient。

文章裡的建議是 agent 直接給**一個表單**，讓使用者可以像操作網頁一樣。

但是讓 agent 產生 UI 的做法分成好幾派，這篇貼文將會討論各種不同的方法。

## LangChain 的分類

![](/post-images/agent-怎麼產生-ui/spectrum.webp)

LangChain 用**介面由誰來寫**來分類，把這些做法排成一條光譜。

越往右每個功能的前端成本越低，但也越不可預測，品牌、無障礙、一致性跟安全都更難保證。

## 元件先由前端寫好

![](/post-images/agent-怎麼產生-ui/pick-component.webp)

**控制型**像 CopilotKit 用 AG-UI 做的方案，前端會先把元件寫好，agent 只決定何時顯示、選哪一個，以及塞什麼資料。

範例是呼叫 `get_weather` 工具後，畫面就顯示對應的天氣卡。

LangChain 說這種做法最好預測，適合機票、訂單確認這種一定要長一樣的畫面，代價是每個功能都要寫元件。

## Google 的 A2UI

![](/post-images/agent-怎麼產生-ui/a2ui-json.webp)

Google 的 A2UI 走**宣告型**，agent 回傳 JSON 描述畫面，前端再用自己的元件渲染，但只能挑目錄裡註冊過的元件，像是 `Card`、`Button`、`TextField`。

他們擔心執行 LLM 產生的程式碼風險較高，才把 A2UI 設計成只傳純資料，沒有可執行程式碼。

2025 年 12 月發表時是 v0.8，a2ui.org 目前標示 v1.0，React、Flutter、SwiftUI 等都有 renderer。

## Vercel 的 json-render

![](/post-images/agent-怎麼產生-ui/json-render.webp)

json-render 是 Vercel Labs 2026 年 1 月開源的框架，也屬於回 JSON 的**宣告型**。

前端先用 Zod 定義元件目錄，agent 產生的 JSON 只能用目錄裡的元件，模型使用 streaming 即時渲染出畫面。

## json-render 跟 A2UI 差在哪

![](/post-images/agent-怎麼產生-ui/json-render-vs-a2ui.webp)

兩個的流程一樣，都是 agent 回 JSON，前端用目錄裡的元件渲染，差在拿來做什麼。

json-render 是一個**套件**，裝進你的產品後，產生 JSON 的 agent 跟渲染 JSON 的前端都是你自己寫的，JSON 格式由你的元件目錄決定。

A2UI 是一個**協定**，規定 agent 回的 JSON 長什麼樣子。別家做的 agent 只要照 A2UI 回 JSON，支援 A2UI 的 App 都能用自己的元件渲染。

## 開放型的 MCP Apps

![](/post-images/agent-怎麼產生-ui/mcp-apps.webp)

最右邊的**開放型**是 MCP Apps，由 MCP server 給 `ui://` 的 HTML，放進 sandbox iframe 裡跑。

提案作者是 OpenAI 跟 Anthropic 的 MCP 維護者加上 MCP-UI 作者。CopilotKit 用 Excalidraw 舉例，在對話裡描述一張圖，回傳的就是可以直接編輯的 Excalidraw 圖。

LangChain 說這種做法最難保證一致跟安全，所以必須隔離。

## 三種可以混著用

LangChain 的文件說，整個產品只選一種做法，是最常見的錯誤。

他們建議看畫面的用途分開用：訂單確認這種流量大、要長得一模一樣的畫面用**控制型**，次要功能跟內部工具用**宣告型**，第三方的功能用**開放型**嵌進來。

所以同一段對話裡，三種其實都可能出現。

A2UI 現在就能跑在 MCP Apps 裡，MCP Apps 也能嵌進 A2UI 的畫面。
