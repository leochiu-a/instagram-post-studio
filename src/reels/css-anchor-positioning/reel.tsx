import s from "./reel.module.css";
import { Caption, CodeBlock } from "@/components/reel-parts";
import { RichText } from "@/components/rich-text";
import { CtaBody } from "@/components/slide-card";
import type { Timeline } from "@/lib/reel/timeline";
import type { ReelDefinition } from "@/lib/reel/types";
import { REEL_METRICS, type Palette } from "@/lib/theme";

const TIP = "刪除後無法復原";

/** 九宮格那一幕依序示範的位置，跟換格的秒數；最後回到 top，接下一幕 */
const AREAS = ["top", "right", "bottom", "left"] as const;
const AREA_AT = [14.2, 15.2, 16.2, 17.2];
const BACK_TO_TOP = 18.2;

/** position-area 支援的版本（MDN browser-compat-data，2026-12-23 查） */
const BROWSERS = [
  ["Chrome", "129"],
  ["Edge", "129"],
  ["Safari", "26"],
  ["Firefox", "147"],
];

/** 頁面上的假內文：[top, left, 寬]，按鈕四周留空 */
const LINES = [
  [-100, 40, 240],
  [-56, 40, 180],
  [-100, 690, 150],
  [40, 40, 220],
  [84, 40, 160],
  [40, 690, 200],
  [400, 40, 240],
  [444, 40, 180],
  [400, 690, 200],
  [444, 690, 150],
];

const tooltipCode = (area: string) => [
  ".tooltip {",
  "  position: absolute;",
  "  position-anchor: --btn;",
  `  position-area: ${area};`,
];

function Bar() {
  return (
    <div className={s.bar}>
      <i />
      <i />
      <i />
    </div>
  );
}

function Scene({ palette }: { palette: Palette }) {
  const demoTop = REEL_METRICS.demo.top;
  return (
    <>
      <Caption name="c1" tone="bad" title={"tooltip 一靠邊\n就**被切掉**？"} palette={palette} />
      <Caption
        name="c2"
        tone="bad"
        title={"以前要用 **JS**\n自己算位置"}
        sub="捲動、改視窗大小，都要重算一次"
        palette={palette}
      />
      <Caption
        name="c3"
        title={"先幫按鈕\n**取名字**"}
        sub="tooltip 用這個名字找到它"
        palette={palette}
      />
      <Caption
        name="c4"
        title={"再選要放\n**哪一格**"}
        sub="position-area 把四周切成九宮格"
        palette={palette}
      />
      <Caption
        name="c5"
        tone="bad"
        title={"可是靠邊時\n會**蓋住按鈕**"}
        sub="上面放不下，它就往回擠"
        palette={palette}
      />
      <Caption
        name="c6"
        title={"加一行\n自己**翻到下面**"}
        sub="上面放不下，就換到下面"
        palette={palette}
      />
      <Caption
        name="c7"
        title={"子選單靠右邊\n也會**自己換邊**"}
        sub="左右翻轉用 flip-inline"
        palette={palette}
      />
      <Caption name="c8" title="瀏覽器支援？" sub="主流瀏覽器都能用了" palette={palette} />

      <div data-r="demo" className={`${s.abs} ${s.window}`} style={{ top: demoTop }}>
        <div className={s.frame}>
          <Bar />
          <div data-r="view" className={s.view}>
            <div data-r="grid" />
            <div className={s.page}>
              <div data-r="lines">
                {LINES.map(([top, left, width]) => (
                  <div key={`${top}-${left}`} className={s.line} style={{ top, left, width }} />
                ))}
              </div>
              <div data-r="btn" className={s.btn}>
                刪除
                <div data-r="tipAbs" className={`${s.tip} ${s.abs}`}>
                  {TIP}
                </div>
              </div>
            </div>
            <div data-r="tipTop" className={`${s.tip} ${s.anchored}`}>
              {TIP}
            </div>
            <div data-r="tipFlip" className={`${s.tip} ${s.anchored} ${s.flip}`}>
              {TIP}
            </div>
            {AREAS.map((area) => (
              <div
                key={area}
                data-r={`area-${area}`}
                className={`${s.tip} ${s.anchored} ${s.value} ${s[area] ?? ""}`}
              >
                {area}
              </div>
            ))}
          </div>
        </div>
        <div data-r="overlay" />
      </div>

      <div data-r="demo2" className={`${s.abs} ${s.window}`} style={{ top: demoTop }}>
        <div className={s.frame}>
          <Bar />
          <div data-r="view2" className={s.view}>
            <div className={`${s.menu} ${s.root}`}>
              <div className={s.item}>重新命名</div>
              <div className={`${s.item} ${s.open}`}>
                分享
                <svg
                  viewBox="0 0 24 24"
                  width="30"
                  height="30"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </div>
              <div className={s.item}>刪除</div>
            </div>
            <div data-r="submenu" className={`${s.menu} ${s.sub}`}>
              <div className={s.item}>複製連結</div>
              <div className={s.item}>寄 Email</div>
            </div>
          </div>
        </div>
        <div data-r="overlay2" />
      </div>

      <CodeBlock
        name="codeJs"
        lang="js"
        lines={[
          "function place() {",
          "  const r = btn.getBoundingClientRect();",
          "  const y = r.top - tip.offsetHeight;",
          "  tip.style.top = `${y}px`;",
          "}",
          'addEventListener("scroll", place);',
          'addEventListener("resize", place);',
        ]}
      />
      <CodeBlock
        name="codeName"
        highlight={1}
        lines={[
          ".btn {",
          "  anchor-name: --btn;",
          "}",
          ".tooltip {",
          "  position: absolute;",
          "  position-anchor: --btn;",
          "}",
        ]}
      />
      {AREAS.map((area) => (
        <CodeBlock
          key={area}
          name={`code-${area}`}
          highlight={3}
          lines={[...tooltipCode(area), "}"]}
        />
      ))}
      <CodeBlock
        name="codeFlip"
        highlight={4}
        lines={[...tooltipCode("top"), "  position-try-fallbacks: flip-block;", "}"]}
      />
      <CodeBlock
        name="codeMenu"
        highlight={4}
        lines={[
          ".submenu {",
          "  position: absolute;",
          "  position-anchor: --share;",
          "  position-area: right span-bottom;",
          "  position-try-fallbacks: flip-inline;",
          "}",
        ]}
      />

      <div className={`${s.abs} ${s.support}`} style={{ top: 660 }}>
        {BROWSERS.map(([name, ver]) => (
          <div key={name} data-r="browser" className={s.browser}>
            <span className={s.browserName}>{name}</span>
            <span className={s.browserVer}>
              {ver}
              <small>+</small>
            </span>
          </div>
        ))}
      </div>
      <div data-r="baseline" className={`${s.abs} ${s.baseline}`} style={{ top: 1280 }}>
        2026 年 12 月列入 Baseline
      </div>

      <div data-r="summary" className={`${s.abs} ${s.summary}`} style={{ top: 270 }}>
        <span>anchor-name:</span> --btn;
        <br />
        <span>position-area:</span> top;
        <br />
        <span>position-try-fallbacks:</span> flip-block;
      </div>
      {/* 結尾直接用貼文的 CTA 頁，整塊往下平移到 9:16 畫布的中間 */}
      <div
        data-r="cta"
        className={s.abs}
        style={{ top: REEL_METRICS.postOffset, left: 0, width: 1080, height: 1350 }}
      >
        <CtaBody
          palette={palette}
          slide={{
            id: "reel-cta",
            kind: "cta",
            subhead: "先收藏，下次做 tooltip 就用它",
            headline: "這支影片對你有幫助嗎？",
            stats: ["按讚", "留言", "分享", "收藏"],
            imageUrl: "",
          }}
        />
      </div>
    </>
  );
}

/** 封面：問題 + 第一幕被切掉的 tooltip。內容置中在個人頁格子的 3:4 裁切範圍（y 240～1680） */
function Cover({ palette }: { palette: Palette }) {
  return (
    <>
      <div className={s.coverEp} style={{ top: 420 }}>
        anchor positioning
      </div>
      <div className={s.coverTitle} style={{ top: 500 }}>
        <RichText
          value={"tooltip 靠邊被切掉\n一定要用 **JS**\n算位置嗎？"}
          palette={{ ...palette, accent: "var(--reel-bad)" }}
        />
      </div>
      <div className={`${s.abs} ${s.window}`} style={{ top: 960 }}>
        <div className={s.frame}>
          <Bar />
          <div className={s.view} style={{ "--p": 0 } as React.CSSProperties}>
            <div className={s.page}>
              {LINES.map(([top, left, width]) => (
                <div key={`${top}-${left}`} className={s.line} style={{ top, left, width }} />
              ))}
              <div className={s.btn}>
                刪除
                <div className={`${s.tip} ${s.abs}`}>{TIP}</div>
              </div>
            </div>
          </div>
        </div>
        {/* tooltip 右緣、可視範圍的上緣 */}
        <div
          className={s.mark}
          style={{ left: "calc(50% + 136px)", top: 22 }}
          dangerouslySetInnerHTML={{ __html: MARK.bad }}
        />
      </div>
    </>
  );
}

/** 以某個容器為原點量位置。畫布在預覽時被 transform 縮放，所以要換算回畫布座標 */
function measurer(base: HTMLElement) {
  const b = base.getBoundingClientRect();
  const k = b.width / base.offsetWidth;
  return (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: (r.left - b.left) / k, y: (r.top - b.top) / k, w: r.width / k, h: r.height / k };
  };
}

const px = (n: number) => `${n}px`;

/** 用 SVG 畫，不用 ✗ ✓ 字元：Noto Sans TC 沒有這兩個字，會掉到系統字型 */
const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const MARK = { bad: icon("M6 6l12 12M18 6L6 18"), ok: icon("M5 12.5l4.5 4.5L19 7") };

function build(root: HTMLElement, tl: Timeline) {
  const q = (name: string) => root.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  const qa = (name: string) => [...root.querySelectorAll<HTMLElement>(`[data-r="${name}"]`)];

  /** 記號：彈出來、留著、淡出 */
  const pop = (el: HTMLElement, at: number, out: number) =>
    tl.track(el, [
      [at, { o: 0, s: 0.3 }],
      [at + 0.4, { o: 1, s: 1, e: "back" }],
      [out, { o: 1 }],
      [out + 0.3, { o: 0, e: "in" }],
    ]);
  /** 直接換掉，不淡入淡出：同一個位置的 tooltip、程式碼換內容用 */
  const swap = (el: HTMLElement, spans: [number, number][]) =>
    tl.track(
      el,
      spans.flatMap(([from, to]): [number, { o: number }][] => [
        [from - 0.01, { o: 0 }],
        [from, { o: 1 }],
        [to - 0.01, { o: 1 }],
        [to, { o: 0 }],
      ]),
    );

  /* ---------- 按鈕在正中間時：名字標籤、九宮格 ---------- */
  const view = q("view");
  const overlay = q("overlay");
  const rel = measurer(q("demo"));
  const inView = measurer(view);
  const btn = rel(q("btn"));
  const tip = rel(q("tipTop"));

  const nameX = tip.x + tip.w + 24;
  const names = [btn, tip].map((r) =>
    tl.create(overlay, s.name, { left: px(nameX), top: px(r.y + r.h / 2 - 24) }, "--btn"),
  );
  const linkTop = tip.y + tip.h / 2 + 24;
  const link = tl.create(overlay, s.link, {
    left: px(nameX + 54),
    top: px(linkTop),
    height: px(btn.y + btn.h / 2 - 24 - linkTop),
  });

  const grid = q("grid");
  const b = inView(q("btn"));
  const gridLines = [
    ...[b.x, b.x + b.w].map((x) => tl.create(grid, s.gridV, { left: px(x) })),
    ...[b.y, b.y + b.h].map((y) => tl.create(grid, s.gridH, { top: px(y) })),
  ];
  const col = { left: px(b.x), width: px(b.w) };
  const row = { top: px(b.y), height: px(b.h) };
  const cells = {
    top: tl.create(grid, s.cell, { ...col, top: "0", height: px(b.y) }),
    right: tl.create(grid, s.cell, { ...row, left: px(b.x + b.w), right: "0" }),
    bottom: tl.create(grid, s.cell, { ...col, top: px(b.y + b.h), bottom: "0" }),
    left: tl.create(grid, s.cell, { ...row, left: "0", width: px(b.x) }),
  };

  /* ---------- 捲到貼近上緣時：✗ 與 ✓ ---------- */
  view.style.setProperty("--p", "0");
  const right = (name: string) => {
    const r = rel(q(name));
    return { x: r.x + r.w - 24, y: r.y + r.h / 2 - 24 };
  };
  const viewTop = rel(view).y;
  const clipped = tl.create(
    overlay,
    s.mark,
    { left: px(right("tipAbs").x), top: px(viewTop - 24) },
    MARK.bad,
  );
  const covers = right("tipTop");
  const covered = tl.create(overlay, s.mark, { left: px(covers.x), top: px(covers.y) }, MARK.bad);
  const flips = right("tipFlip");
  const flipped = tl.create(
    overlay,
    `${s.mark} ${s.ok}`,
    { left: px(flips.x), top: px(flips.y) },
    MARK.ok,
  );
  view.style.removeProperty("--p");

  const view2 = q("view2");
  view2.style.setProperty("--p", "0");
  const sub = measurer(q("demo2"))(q("submenu"));
  const subOk = tl.create(
    q("overlay2"),
    `${s.mark} ${s.ok}`,
    { left: px(sub.x - 24), top: px(sub.y - 24) },
    MARK.ok,
  );
  view2.style.removeProperty("--p");

  /* ================= 時間軸 ================= */
  tl.track(q("header"), [
    [0, { o: 0, x: -40 }],
    [0.5, { o: 1, x: 0 }],
    [36, { o: 1 }],
    [36.5, { o: 0, e: "in" }],
    [40.5, { o: 0 }],
    [41, { o: 1 }],
  ]);
  // 示範視窗從第 0 秒就在畫面上，觀眾第一眼就看到被切掉的 tooltip
  tl.track(q("demo"), [
    [0, { o: 0, y: 60 }],
    [0.4, { o: 1, y: 0 }],
    [30, { o: 1 }],
    [30.4, { o: 0, y: -40, e: "in" }],
  ]);
  // 捲動：貼近上緣 → 正中間 → 貼近上緣 → 捲到下緣再回來，看它換邊。
  // 瀏覽器會記住上一次放得下的位置，只有放不下才換，所以停在正中間時它不會翻回去，要捲到另一頭
  tl.track(view, [
    [8.2, { p: 0 }],
    [9.2, { p: 1, e: "inOut" }],
    [19, { p: 1 }],
    [20, { p: 0, e: "inOut" }],
    [26.4, { p: 0 }],
    [27.6, { p: 1.8, e: "inOut" }],
    [28.4, { p: 1.8 }],
    [29.4, { p: 0, e: "inOut" }],
  ]);

  // 1. 痛點
  tl.show(q("c1"), 0.1, 3);
  tl.track(q("tipAbs"), [
    [0.5, { o: 0, y: 20 }],
    [0.9, { o: 1, y: 0 }],
    [8, { o: 1 }],
    [8.3, { o: 0, e: "in" }],
  ]);
  pop(clipped, 1.1, 8);

  // 2. 以前用 JS 算
  tl.show(q("c2"), 3.2, 8);
  tl.show(q("codeJs"), 3.5, 8);

  // 3. 取名字
  tl.show(q("c3"), 8.2, 13);
  tl.show(q("codeName"), 8.5, 13);
  tl.track(q("codeName-hl"), [
    [9.3, { hl: 0 }],
    [9.7, { hl: 1 }],
  ]);
  pop(names[0], 9.8, 13);
  tl.track(link, [
    [10.4, { ch: 0 }],
    [10.8, { ch: 100 }],
    [13, { ch: 100 }],
    [13.3, { ch: 100, o: 0, e: "in" }],
  ]);
  pop(names[1], 10.7, 13);
  tl.track(q("tipTop"), [
    [9.2, { o: 0, y: 20 }],
    [9.6, { o: 1, y: 0 }],
    [13.4, { o: 1 }],
    [13.7, { o: 0, e: "in" }],
    [18.5, { o: 0 }],
    [18.8, { o: 1 }],
    [24.99, { o: 1 }],
    [25, { o: 0 }],
  ]);

  // 4. 九宮格
  tl.show(q("c4"), 13.2, 18.8);
  tl.track(q("lines"), [
    [13.2, { o: 1 }],
    [13.6, { o: 0 }],
    [18.6, { o: 0 }],
    [19, { o: 1 }],
  ]);
  gridLines.forEach((line, i) =>
    tl.track(line, [
      [13.5 + i * 0.1, { o: 0 }],
      [13.9 + i * 0.1, { o: 1 }],
      [18.4, { o: 1 }],
      [18.7, { o: 0, e: "in" }],
    ]),
  );
  AREAS.forEach((area, i) => {
    const span: [number, number] = [AREA_AT[i], AREA_AT[i + 1] ?? BACK_TO_TOP];
    swap(q(`area-${area}`), [span]);
    swap(cells[area], [span]);
    if (i > 0) swap(q(`code-${area}`), [span]);
    tl.track(q(`code-${area}-hl`), [[AREA_AT[0], { hl: 1 }]]);
  });
  // top 的程式碼進場、讓位給另外三格，再回來留到加上 flip-block 為止
  tl.track(q("code-top"), [
    [13.4, { o: 0, y: 50 }],
    [13.9, { o: 1, y: 0 }],
    [AREA_AT[1] - 0.01, { o: 1 }],
    [AREA_AT[1], { o: 0 }],
    [BACK_TO_TOP - 0.01, { o: 0 }],
    [BACK_TO_TOP, { o: 1 }],
    [22.79, { o: 1 }],
    [22.8, { o: 0 }],
  ]);

  // 5. 靠邊時蓋住按鈕
  tl.show(q("c5"), 19, 22.4);
  pop(covered, 20.1, 24.7);

  // 6. flip-block（配樂在 25 秒 drop）
  tl.show(q("c6"), 22.6, 29.8);
  tl.track(q("codeFlip"), [
    [22.79, { o: 0 }],
    [22.8, { o: 1 }],
    [29.8, { o: 1 }],
    [30.3, { o: 0, y: -50, e: "in" }],
  ]);
  tl.track(q("codeFlip-hl"), [
    [23.2, { hl: 0 }],
    [23.6, { hl: 1 }],
  ]);
  tl.track(q("tipFlip"), [
    [24.99, { o: 0 }],
    [25, { o: 1, s: 0.9 }],
    [25.35, { o: 1, s: 1, e: "back" }],
  ]);
  pop(flipped, 25.2, 26.2);

  // 7. 第二例：子選單左右翻
  tl.show(q("c7"), 30.2, 35.8);
  tl.show(q("demo2"), 30.4, 35.8);
  tl.show(q("codeMenu"), 30.6, 35.8);
  tl.track(q("codeMenu-hl"), [
    [31.4, { hl: 0 }],
    [31.8, { hl: 1 }],
  ]);
  tl.track(view2, [
    [32.2, { p: 1 }],
    [33.4, { p: 0, e: "inOut" }],
  ]);
  pop(subOk, 33.5, 35.6);

  // 8. 瀏覽器支援
  tl.show(q("c8"), 36, 40.2);
  qa("browser").forEach((el, i) =>
    tl.show(el, 36.3 + i * 0.2, 40.2, { from: { o: 0, y: 60, s: 0.9 }, to: { o: 0, s: 0.9 } }),
  );
  tl.show(q("baseline"), 37.4, 40.2, { from: { o: 0, s: 0.8 } });

  // 9. 結尾：貼文同款的 CTA 頁
  tl.show(q("summary"), 40.7, null, { d: 0.6, from: { o: 0, s: 0.85 } });
  tl.show(q("cta"), 41.1, null, { d: 0.6 });
}

export const cssAnchorPositioning: ReelDefinition = {
  id: "css-anchor-positioning",
  title: "CSS anchor positioning：tooltip 不用 JS 算位置",
  handle: "@leo.web.dev",
  series: "CSS 小技巧",
  tag: "anchor",
  theme: "dark",
  duration: 45,
  poster: 25.9,
  Scene,
  Cover,
  build,
  music: {
    style: "lofi",
    drop: 25,
    cues: [
      ...[1.3, 20.3].map((at) => ({ kind: "bonk" as const, at })),
      ...[3.2, 8.2, 13.2, 19, 22.6, 30.2, 36, 40.7].map((at) => ({ kind: "whoosh" as const, at })),
      ...AREA_AT.map((at) => ({ kind: "chime" as const, at, note: 76 })),
      { kind: "chime", at: 25.2, note: 84 },
      { kind: "chime", at: 25.35, note: 88 },
      // 捲到下緣、捲回上緣，tooltip 各換一次邊
      { kind: "chime", at: 27.3, note: 76 },
      { kind: "chime", at: 29, note: 76 },
      { kind: "chime", at: 33.7, note: 88 },
      { kind: "chime", at: 40.8, note: 81 },
      { kind: "chime", at: 40.95, note: 88 },
    ],
  },
};
