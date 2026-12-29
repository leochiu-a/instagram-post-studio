---
title: "Popover 和 Dialog 怎麼選"
handle: "@leo.web.dev"
topic: "前端"
theme: "dark"
created: "2026-12-22T04:00:00.000Z"
caption: |-
  以前自己刻彈窗，最煩的就是要處理遮罩跟 focus trap。如果漏掉 focus trap，使用者按幾下 Tab，focus 就會跑到後面的按鈕上。

  但現在瀏覽器都幫我們處理好了，只要用 dialog 的 showModal() 打開就可以。

  不過原生的彈窗有 dialog 跟 popover 兩種，很容易分不清楚。我會用「使用者需不需要回應」來區分，像刪除確認一定要使用者回應，就用 dialog。而下拉選單不理它也沒關係，就用 popover。

  另外還有兩個坑，圖裡放不下。一個是 modal 開著的時候跳 toast，雖然看得到，但上面的按鈕會按不到。另一個是「還沒儲存」的提醒，如果使用者連按兩次 Esc，就會直接被跳過。

  這兩個坑我都寫在文章裡，連結在留言。

  #前端 #前端開發 #網頁開發 #HTML #webdev #frontend #accessibility
comment: |-
  完整文章：https://leochiu.com/blog/popover-vs-dialog
aiGenerated: true
scheduled: "2026-12-30T10:00:00.000Z"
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

# 彈窗該用 Popover 還是 Dialog？

![](/post-images/popover-和-dialog-怎麼選/cover.webp)

## modal 不只是多了一層遮罩

如果自己用 div 刻彈窗，通常會加一層半透明遮罩，然後就以為彈窗刻完了。

雖然滑鼠點不到後面了，但按了幾下 Tab，**focus 會跑到後面的按鈕上**，螢幕閱讀器也還是讀得到後面的內容。

如果用 `<dialog>` 的 `showModal()` 打開就沒有這個問題，後面整頁都會變成 `inert`，這種狀態才叫 modal。

而 Popover 跟 Modal 最大的不同是，Popover 打開時不會擋住後面。

## 用「使用者需要回應嗎」來區分

![](/post-images/popover-和-dialog-怎麼選/respond-or-not.webp)

可以用「使用者需要回應嗎」來區分 Dialog 跟 Popover。

Dialog 就像店員走過來問你問題，你一定得回應，或至少說一聲不用了。

Popover 比較像便利貼，看完不理它也沒關係。

## Dialog 跟 popover 的差別

![](/post-images/popover-和-dialog-怎麼選/built-in.webp)

`<dialog>` 是一個元素，瀏覽器知道它是對話框，可以使用 `showModal()` 叫它出來。

`popover` 是屬性，可以掛在任何元素上，但瀏覽器不知道你拿它來做什麼，做成選單需要**自己補** `role="menu"`。

## 開 dialog 不用寫 JS 了

![](/post-images/popover-和-dialog-怎麼選/invoker-commands.webp)

以前 popover 只寫 HTML 就能開，dialog 還要用 JS 呼叫 `showModal()`。

但現在按鈕加上 `commandfor` 跟 `command` 就可以了，popover 也能用同一套寫法，**主要瀏覽器都支援了這個功能**。

## 點背景關掉 dialog

瀏覽器的設計是 dialog 預設按 Esc 會關閉，但點背景遮罩卻不會關閉。

所以以前想做點背景關閉，要自己判斷使用者是不是點在 dialog 外面。

但現在加 `closedby="any"` 就好。

之前就差 Safari，可喜可賀的是 **12/14 的 Safari 27.3 也支援了**。

如果連 Esc 都不想讓它關，就寫 `closedby="none"`，記得自己放關閉按鈕。

## 我會這樣選

刪除確認、登入，使用者**沒回答就不能繼續**的，用 `<dialog>` 加 `showModal()`，這叫 modal dialog。

像 Gmail 的寫信視窗，要填寫但不用擋住頁面，用 `<dialog>` 加 `show()`，這叫非 modal dialog。

下拉選單、月曆用 `popover`，不用理它也沒關係。

Toast 要用 `popover="manual"`，不然點一下旁邊就會關掉。

UX 研究機構 Nielsen Norman Group（NN/g）建議 modal 不要用太多，留給不可逆的操作，或不填就沒辦法往下走的資訊。
