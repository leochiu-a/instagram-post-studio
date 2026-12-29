// 在 https://www.threads.com/insights（最新貼文排序）用 javascript_tool 執行整份檔案。
// 逐篇點開左側清單、讀右側的數字，只讀不寫。一次最多跑 25 秒，回傳 done: false 就原樣再執行一次。
// rows 的欄位跟 pnpm threads-sync 收的一樣，加上 category 就能存。
const DAYS = 30;
const state = (window.threadsCollector ??= { rows: {}, done: false });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deadline = Date.now() + 25_000;

/** "2,203" 或 "1.4 萬"。不是數字就是 null */
function number(text) {
  const match = text?.trim().match(/^([\d,]+(?:\.\d+)?)\s*(萬)?$/);
  if (!match) return null;
  return Math.round(Number(match[1].replaceAll(",", "")) * (match[2] ? 10_000 : 1));
}
const items = () =>
  [...document.querySelectorAll("a[role=link]")].filter(
    (link) => link.innerText.match(/觀看次數/g)?.length === 1,
  );
const postId = (path) => path.match(/\/insights\/post\/([\w-]+)/)?.[1];
const idOf = (link) => postId(new URL(link.href).pathname);

/** 右側某個指標的值，沒有這一格就是 null */
function metric(name) {
  const text = document.body.innerText;
  const detail = text.slice(text.lastIndexOf("貼文洞察報告"));
  return number(detail.match(new RegExp(`\\n${name}\\n+([^\\n]+)`))?.[1]);
}

while (!state.done && Date.now() < deadline) {
  const link = items().find((each) => !state.rows[idOf(each)]);
  if (!link) {
    const before = items().length;
    items().at(-1)?.scrollIntoView();
    await sleep(2000);
    state.done = items().length === before && before > 0;
    continue;
  }

  const id = idOf(link);
  const text = link.innerText
    .split("\n")
    .filter((line) => line.trim() && number(line) === null && line !== "觀看次數")
    .join(" ")
    .slice(0, 80);

  link.click();
  // 換頁時右側會先清空，等到新的數字出現才讀，才不會記到上一篇的
  await sleep(300);
  const ready = () => postId(location.pathname) === id && metric("瀏覽次數") !== null;
  for (let i = 0; i < 24 && !ready(); i++) await sleep(250);
  if (!ready()) throw new Error(`${id} 的數字一直沒出現，重新整理頁面再執行一次`);

  const postedAt = document.querySelector("time").getAttribute("datetime");
  if (Date.now() - Date.parse(postedAt) > DAYS * 86_400_000) {
    state.done = true;
    break;
  }
  state.rows[id] = {
    id,
    text,
    postedAt,
    views: metric("瀏覽次數"),
    profileViews: metric("個人檔案瀏覽次數"),
    follows: metric("追蹤次數"),
  };
}

const rows = Object.values(state.rows);
// totalViews 用來核對抄成檔案後的數字，pnpm threads-sync 會印同一個總和
const totalViews = rows.reduce((total, row) => total + row.views, 0);
// oxlint-disable-next-line no-unused-expressions -- javascript_tool 回傳最後一個運算式的值
({ done: state.done, count: rows.length, totalViews, rows: state.done ? rows : [] });
