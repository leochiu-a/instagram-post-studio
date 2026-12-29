// 在 https://www.threads.com/insights 的「概觀」執行，讀出每天的總追蹤數。
// 圖上的線是照數字畫的，用左邊刻度換算回來就是原本的整數。
const card = [...document.querySelectorAll('[role="button"], button')].find((each) =>
  each.textContent.startsWith("淨追蹤者人數"),
);
card?.click();
await new Promise((resolve) => setTimeout(resolve, 2000));

const chart = [...document.querySelectorAll("svg")].find(
  (each) => each.getBoundingClientRect().width > 250,
);
const labels = [...(chart?.querySelectorAll("text") ?? [])];
const ticks = labels
  .filter((each) => /^[\d,]+$/.test(each.textContent))
  .map((each) => ({
    value: Number(each.textContent.replaceAll(",", "")),
    y: Number(/,\s*([\d.]+)\)/.exec(each.parentElement.getAttribute("transform"))?.[1]) - 0.5,
  }))
  .filter(({ y }) => !Number.isNaN(y))
  .toSorted((a, b) => a.y - b.y);
const [top, bottom] = [ticks[0], ticks.at(-1)];
const start = labels.map((each) => /^(\d+)月(\d+)日$/.exec(each.textContent)).find(Boolean);
const line = chart?.querySelector("path")?.getAttribute("d") ?? "";

const isReady = card && start && ticks.length > 1;
const month = isReady ? Number(start[1]) - 1 : 0;
const now = new Date();
const year = now.getFullYear() - (month > now.getMonth() ? 1 : 0);
const rows = isReady
  ? [...line.matchAll(/[ML][\d.]+,([\d.]+)/g)].map(([, y], index) => {
      const perPixel = (top.value - bottom.value) / (bottom.y - top.y);
      return {
        date: new Date(Date.UTC(year, month, Number(start[2]) + index)).toISOString().slice(0, 10),
        followers: Math.round(top.value - (Number(y) - top.y) * perPixel),
      };
    })
  : [];

// oxlint-disable-next-line no-unused-expressions -- javascript_tool 回傳最後一個運算式
({
  days: rows.length,
  rows,
  error: isReady ? null : "沒看到淨追蹤者的圖，重新整理、選「過去 30 天」再執行",
});
