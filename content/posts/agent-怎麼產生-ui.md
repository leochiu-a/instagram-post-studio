---
title: "Agent 怎麼產生 UI"
handle: "@leo.web.dev"
topic: "AI 開發"
theme: "light"
created: "2026-12-18T10:00:00.000Z"
caption: |-
  叫 agent 幫你訂餐廳，只能用文字的話，日期、時間、人數得一題一題來回問。

  這一年多 Google、OpenAI、Anthropic 跟幾個開源團隊各自推出讓 agent 直接回 UI 的做法，想把這種一來一回改成直接給你一張表單。攤成一條光譜就差在介面是誰寫的，前端寫得越少，品牌、無障礙跟安全就越難顧。

  這篇拆了光譜上的三派做法，元件前端先寫好、交給 agent 決定何時顯示的那一派，讓 agent 回 JSON 描述畫面的 Google A2UI，還有讓 MCP server 直接給一段 HTML 放進 sandbox iframe 跑的 MCP Apps，最後是 LangChain 建議怎麼把三種混在一起用。

  三派底下還有一層 AG-UI 管 agent 跟前端怎麼傳資料，這篇先沒細講，整理的來源連結放在第一則留言。

  如果是你們自己的產品，會想讓 agent 動態組畫面，還是元件都先寫好比較安心？

  #前端 #軟體工程師 #AIAgent #A2UI #MCP #frontend #AI
comment: |-
  LangChain 的整理：https://docs.langchain.com/oss/javascript/langchain/frontend/generative-ui-overview
  A2UI：https://a2ui.org/
  json-render：https://json-render.dev/
  MCP Apps：https://blog.modelcontextprotocol.io/posts/2025-11-21-mcp-apps/
aiGenerated: true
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

# AI 產生 UI 的標準正在大亂鬥

![](/post-images/agent-怎麼產生-ui/cover.webp)

## 用打字訂餐廳有多慢

![](/post-images/agent-怎麼產生-ui/chat-vs-form.webp)

Google 發表 A2UI 的文章拿訂餐廳舉例，如果只用文字讓 agent 幫你訂位，就得一題一題來回問，他們直接形容這樣 slow and inefficient。

文章裡的建議是直接給**一張表單**，上面放好日期選擇器、時間選擇器跟送出按鈕。

從前端先寫好元件到直接塞 HTML 進來，讓 agent 產生 UI 的做法分成好幾派。

## LangChain 的分類

![](/post-images/agent-怎麼產生-ui/spectrum.webp)

LangChain 文件照**介面由誰來寫**，把這些做法排成一條光譜。

越往右每個功能的前端成本越低，但也越不可預測，品牌、無障礙、一致性跟安全都更難保證。

## 元件先由前端寫好

![](/post-images/agent-怎麼產生-ui/pick-component.webp)

**控制型**像 CopilotKit 用 AG-UI 做的方案，前端會先把元件寫好，agent 只決定何時顯示、選哪一個，以及塞什麼資料。

範例是呼叫 `get_weather` 工具後，畫面就顯示對應的天氣卡。

LangChain 說這種做法最好預測，適合機票、訂單確認這種一定要長一樣的畫面，代價是每個功能都要寫元件。

## Google 的 A2UI

![](/post-images/agent-怎麼產生-ui/a2ui-json.webp)

Google 的 A2UI 走**宣告型**，agent 回傳 JSON 描述畫面，前端再用自己的元件渲染，但只能挑前端註冊在目錄裡的元件，像是 `Card`、`Button`、`TextField`。

他們擔心執行 LLM 產生的程式碼風險高，才把 A2UI 設計成只傳純資料，沒有可執行程式碼。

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

提案作者是 OpenAI 跟 Anthropic 的 MCP 核心維護者加上 MCP-UI 作者。CopilotKit 用 Excalidraw 舉例，在對話裡描述一張圖，回來的就是可以直接編輯的 Excalidraw 圖。

LangChain 說這種做法最難保證一致跟安全，所以必須隔離。

## 也許不用選邊

A2UI 的 roadmap 就寫了 A2UI inside MCP Apps, and MCP Apps inside A2UI surfaces。

LangChain 在文件裡寫：

Choosing a single approach for an entire product is the most common mistake.

他們建議高流量、品牌關鍵的核心用**控制型**，長尾次要功能用**宣告型**，第三方功能用**開放型**嵌入。三種做法底下都共用 AG-UI 這層雙向傳輸層，整理的資料放在留言區。
