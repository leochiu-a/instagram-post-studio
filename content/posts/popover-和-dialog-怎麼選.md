---
title: "Popover 和 Dialog 怎麼選"
handle: "@leo.web.dev"
topic: "前端"
theme: "dark"
created: "2026-12-22T04:00:00.000Z"
caption: |-
  自己刻的彈窗加了一層遮罩，背景是變暗了，按幾下 Tab 焦點還是會跑到後面的按鈕上。

  瀏覽器內建的 dialog 跟 popover 都能做彈窗，差別在使用者需不需要回應。刪除確認要等他按了才能繼續，下拉選單不理它也沒差。

  這篇整理了兩者各幫你做了什麼、怎麼不寫 JS 就打開 dialog，還有 Safari 27.3 剛支援的 closedby，以及 modal 打開時 toast 按不到的坑。

  「還沒儲存」的提醒為什麼連按兩次 Esc 就擋不住，還有 tooltip 該用哪一種 popover，圖裡放不下，寫在文章裡，連結在留言。

  你們專案的彈窗是自己刻的，還是已經換成原生的了？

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

## 背景變暗，不等於 modal

自己用 div 刻彈窗，常常加一層半透明遮罩，把背景蓋暗就算完成。

但遮罩只擋得住滑鼠。按幾下 Tab，焦點就跑到後面的按鈕上，螢幕閱讀器也還讀得到整個頁面。

Modal 是指頁面其他部分都變成 `inert`，點不到、Tab 不到，也讀不到。`<dialog>` 的 `showModal()` 會**一次處理好**，popover 則**永遠不是 modal**。

## 使用者需要回應嗎

![](/post-images/popover-和-dialog-怎麼選/respond-or-not.webp)

Dialog 是介面停下來問一件事，像店員走過來問你問題，你得回答，或至少說不用了。

Popover 比較像便利貼，看完點別的地方就消失，不理它也沒差。

## 瀏覽器各做了什麼

![](/post-images/popover-和-dialog-怎麼選/built-in.webp)

`<dialog>` 是元素，本身就是對話框。`popover` 是屬性，掛在什麼元素上都可以，但**只加行為、不加語意**，做成選單要自己補 `role="menu"`。

## 開 dialog 不用寫 JS 了

![](/post-images/popover-和-dialog-怎麼選/invoker-commands.webp)

以前 popover 寫 HTML 就能開，dialog 卻得用 JS 呼叫 `showModal()`。

現在用 `commandfor` 指定目標、`command` 指定動作就好，popover 也能這樣開，**主要瀏覽器都支援了**。

## 點背景就關掉 dialog

Modal dialog 預設按 Esc 會關，點背景沒有反應。以前想點背景關閉，得自己判斷有沒有點在 dialog 外面。

現在加上 `closedby="any"` 就好。之前一直缺 Safari，**12/14 推出的 Safari 27.3 也支援了**。

反過來，不想讓使用者按 Esc 就關掉，可以寫 `closedby="none"`，只留下你自己放的關閉按鈕。

## 看得到卻按不到的 toast

![](/post-images/popover-和-dialog-怎麼選/toast-inert.webp)

Modal 打開時，再跳出一個放在 `<dialog>` 外面的 toast，它會顯示在最上面，但**按鈕點不到，焦點也進不去**。

要在 modal 裡用的 popover，記得放進 `<dialog>` 裡面。Chrome 159 實測，放進去就能正常點。

## 怎麼選

刪除確認、登入這種**要先回應才能繼續**的，用 `<dialog>` 加 `showModal()`。

要回應但不用擋住頁面，像 Gmail 的寫信視窗，用 `<dialog>` 加 `show()`。

下拉選單、月曆、toast 這種**不理也沒差**的，用 `popover`。

Modal 也不是越多越好。Nielsen Norman Group 建議只用在必要的時候，像是不可逆的操作，或流程繼續下去非填不可的資訊。
