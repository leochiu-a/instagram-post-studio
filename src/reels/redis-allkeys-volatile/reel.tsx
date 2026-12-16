import s from "./reel.module.css";
import p from "../redis-shared/panel.module.css";
import { Caption } from "@/components/reel-parts";
import type { Timeline } from "@/lib/reel/timeline";
import type { ReelDefinition } from "@/lib/reel/types";
import type { Palette } from "@/lib/theme";
import {
  Ending,
  Steps,
  evict,
  measurer,
  policyKeys,
  pop,
  px,
  type Keys,
  type PolicyAt,
  type Rect,
} from "../redis-shared/panel";

/**
 * 第 2 集：策略名稱分兩半。前半（allkeys／volatile）決定「從哪個框挑」，後半（lru／ttl）決定「怎麼比」。
 *
 * 第一版把 6 個 key 排成格子、靠變暗與卡片上的小字表達範圍和規則，使用者回饋難懂、一個畫面重點太多。
 * 這一版把兩半各畫成一種東西：範圍是兩個框（沒設 TTL 的、有 TTL 的），規則是每個 key 上的長條，
 * 長條上直接寫它比的數字，最長（或最短）的那個被刪。換策略時只有換掉的那一半在動。
 */

interface Row {
  name: string;
  /** 多久沒用：[文字, 長條長度 0～100]。長度只排出順序，不是等比例（5 小時對 3 秒畫等比例會看不到） */
  idle: [string, number];
  /** 還剩多久過期；null 是沒設 TTL */
  ttl: [string, number] | null;
}

/** 第 0 個在「不能丟」的框，其餘在「快取」框 */
const ROWS: Row[] = [
  { name: "config:site", idle: ["5 小時沒用", 100], ttl: null },
  { name: "session:42", idle: ["3 秒沒用", 5], ttl: ["剩 30 分", 50] },
  { name: "cache:list", idle: ["20 分鐘沒用", 60], ttl: ["剩 1 小時", 100] },
  { name: "cache:rank", idle: ["2 分鐘沒用", 30], ttl: ["剩 2 分", 8] },
];
const [CONFIG, SESSION, LIST, RANK] = [0, 1, 2, 3];
const CACHE_ROWS = [SESSION, LIST, RANK];
/** 長條最長幾 px：右邊要留位置給長條上的文字 */
const BAR_MAX = 360;

const TABLE = [
  { rule: "最久沒用", algo: "LRU", allkeys: "allkeys-lru", volatile: "volatile-lru" },
  { rule: "最少使用", algo: "LFU", allkeys: "allkeys-lfu", volatile: "volatile-lfu" },
  { rule: "隨機", algo: "random", allkeys: "allkeys-random", volatile: "volatile-random" },
  { rule: "最快過期", algo: "TTL", allkeys: "", volatile: "volatile-ttl" },
];
/** 兩集演過的策略：表格出齊後依序框起來，讓觀眾把表跟示範對起來 */
const SEEN = [
  "noeviction",
  "allkeys-random",
  "allkeys-lru",
  "allkeys-lfu",
  "volatile-lru",
  "volatile-ttl",
];
const PICKS = [
  { policy: "allkeys-lru", when: "整台都是快取，不知道選哪個就用它（官方建議）" },
  { policy: "allkeys-lfu", when: "少數 key 長期很熱，又常有批次掃描" },
  { policy: "volatile-lru", when: "快取和不能丟的資料放在同一台" },
];

/**
 * 各幕的開始時間。每一步都要停得夠久讓人看清楚（使用者回饋過太快），
 * 時間從這幾個數字推算，要調節奏只改這裡
 */
const SPLIT = 6.6;
/** 三回合：allkeys-lru、volatile-lru、volatile-ttl */
const R0 = 14.6;
const R1 = 25.6;
const R2 = 36.2;
const TRAP = 46.2;
const TABLE_AT = 54.8;
const RECAP_AT = 76.2;
const END = 81.4;
/** 前兩回合先講範圍、再講規則：規則那一句從這裡開始 */
const R0_RULE = R0 + 3.6;
const R1_RULE = R1 + 3.8;
/** 三回合各自刪掉一個 key 的時間（紅框出現） */
const V0 = R0_RULE + 3.0;
const V1 = R1_RULE + 2.6;
const V2 = R2 + 4.6;

const POLICY_AT: PolicyAt = [
  [0, "allkeys-lru"],
  [R1 + 0.2, "volatile-lru"],
  [R2 + 0.2, "volatile-ttl"],
  [TRAP + 0.2, "volatile-lru"],
];
const POLICIES = [...new Set(POLICY_AT.map(([, policy]) => policy))];

const X_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

function RowView({ row, i }: { row: Row; i: number }) {
  return (
    <div data-r={`row${i}`} className={s.row}>
      <span className={s.rowName}>{row.name}</span>
      <div className={s.bars}>
        <div data-r={`idle${i}`} className={s.barLine}>
          <span className={s.bar} style={{ width: (row.idle[1] / 100) * BAR_MAX }} />
          <span className={s.barText}>{row.idle[0]}</span>
        </div>
        <div data-r={`ttl${i}`} className={s.barLine}>
          {row.ttl ? (
            <>
              <span className={s.bar} style={{ width: (row.ttl[1] / 100) * BAR_MAX }} />
              <span className={s.barText}>{row.ttl[0]}</span>
            </>
          ) : (
            <span className={`${s.barText} ${s.noBar}`}>沒設 TTL，不會過期</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Scene({ palette }: { palette: Palette }) {
  return (
    <>
      <Caption name="c1" tone="bad" title={"記憶體滿了\n**設定檔**被刪掉了？"} palette={palette} />
      <Caption name="c2" title="策略名稱**分兩半**" palette={palette} />
      <Caption name="r0a" tone="tint-1" title={"**allkeys**\n兩個框都能刪"} palette={palette} />
      <Caption name="r0b" tone="tint-3" title={"**lru**\n刪最久沒用的"} palette={palette} />
      <Caption
        name="r1a"
        tone="tint-1"
        title={"**volatile**\n只能刪快取框"}
        sub="沒設 TTL 的 key 不會被刪"
        palette={palette}
      />
      <Caption
        name="r1b"
        tone="tint-3"
        title={"還是 **lru**\n快取裡最久沒用的先刪"}
        palette={palette}
      />
      <Caption name="r2" tone="tint-3" title={"後半換成 **ttl**\n刪最快過期的"} palette={palette} />
      <Caption
        name="trap"
        tone="bad"
        title={"沒設 TTL 的話\n**volatile** 沒東西可刪"}
        sub="用 volatile，能刪的 key 都得設 TTL"
        palette={palette}
      />
      <Caption
        name="c8"
        title="所以**怎麼選**？"
        sub="先看從哪個框挑，再看怎麼比"
        palette={palette}
      />
      <Caption name="c9" title={"不確定就用\n**allkeys-lru**"} palette={palette} />

      {/* 目前的策略：前半是範圍的顏色、後半是規則的顏色，正在講的那一半底下會亮 */}
      <div data-r="policy" className={`${s.abs} ${s.policy}`} style={{ top: 560 }}>
        <div className={s.policyLabel}>maxmemory-policy</div>
        <div className={s.polVals}>
          {POLICIES.map((policy) => {
            const [pre, suf] = policy.split("-");
            return (
              <span key={policy} data-r={`pol-${policy}`} className={s.polVal}>
                <span className={s.pre}>
                  <i data-r={`hlpre-${policy}`} className={s.hl} />
                  {pre}
                </span>
                -
                <span className={s.suf}>
                  <i data-r={`hlsuf-${policy}`} className={s.hl} />
                  {suf}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <div data-r="stage" className={s.abs} style={{ inset: 0 }}>
        <div data-r="boxKeep" className={`${s.abs} ${s.box}`} style={{ top: 730 }}>
          <i data-r="onKeep" className={s.boxOn} />
          <div className={s.boxLabel}>不能丟的資料・沒設 TTL</div>
          <RowView row={ROWS[CONFIG]} i={CONFIG} />
        </div>
        <div data-r="boxCache" className={`${s.abs} ${s.box}`} style={{ top: 940 }}>
          <i data-r="onCache" className={s.boxOn} />
          <div className={s.boxLabel}>快取・有 TTL</div>
          {CACHE_ROWS.map((i) => (
            <RowView key={ROWS[i].name} row={ROWS[i]} i={i} />
          ))}
          <div data-r="empty" className={s.empty}>
            沒有設 TTL 的 key
          </div>
        </div>
        <div className={`${s.abs} ${s.cmds}`} style={{ top: 1340 }}>
          <div data-r="set" className={p.pill}>
            <span>&gt;</span>SET cache:news …
          </div>
          <div data-r="err" className={`${p.pill} ${p.err}`}>
            (error) OOM command not allowed
          </div>
        </div>
        <div data-r="ov" />
      </div>

      {/* 策略名稱拆成兩半：前半決定從哪個框挑、後半決定怎麼比 */}
      <div data-r="split" className={`${s.abs} ${s.split}`} style={{ top: 660 }}>
        <div className={s.half}>
          <code className={`${s.splitCode} ${s.pre}`}>allkeys</code>
          <div data-r="labL" className={`${s.splitLabel} ${s.pre}`}>
            從哪個框挑
          </div>
          <div data-r="optL" className={s.splitOpt}>
            allkeys／volatile
          </div>
        </div>
        <div className={s.dash}>-</div>
        <div className={s.half}>
          <code className={`${s.splitCode} ${s.suf}`}>lru</code>
          <div data-r="labR" className={`${s.splitLabel} ${s.suf}`}>
            怎麼比
          </div>
          <div data-r="optR" className={s.splitOpt}>
            lru／lfu／random／ttl
          </div>
        </div>
      </div>

      <div data-r="table" className={`${s.abs} ${s.table}`} style={{ top: 470 }}>
        <div data-r="trow" className={`${s.trow} ${s.thead}`}>
          <span />
          <span>
            allkeys<small>兩個框都能挑</small>
          </span>
          <span>
            volatile<small>只挑快取框</small>
          </span>
        </div>
        {TABLE.map((row) => (
          <div key={row.algo} data-r="trow" className={s.trow}>
            <span className={s.rule}>
              {row.rule}
              <small>{row.algo}</small>
            </span>
            {[row.allkeys, row.volatile].map((policy, i) =>
              policy ? (
                <code key={policy} data-r={`cell-${policy}`} className={s.cell}>
                  {policy}
                </code>
              ) : (
                <span key={i} className={s.none}>
                  —
                </span>
              ),
            )}
          </div>
        ))}
        <div data-r="trow" className={s.trow}>
          <span className={s.rule}>
            不刪
            <small>預設</small>
          </span>
          <code data-r="cell-noeviction" className={`${s.cell} ${s.span}`}>
            noeviction
          </code>
        </div>
        <div data-r="trow" className={s.footnote}>
          另有 <code>allkeys-lrm</code>／<code>volatile-lrm</code>：看最後一次寫入（Redis 8.6+）
        </div>
      </div>

      <Steps
        name="hint"
        top={1130}
        items={["框起來的是兩集演過的 6 種"]}
        numbered={false}
        palette={palette}
      />
      <Steps name="pick" top={1130} items={PICKS.map((pick) => pick.when)} palette={palette} />

      <div className={`${s.abs} ${s.recap}`} style={{ top: 620 }}>
        <div data-r="recap0" className={s.recapLine}>
          <b className={s.pre}>allkeys／volatile</b>從哪個框挑
        </div>
        <div data-r="recap1" className={s.recapLine}>
          <b className={s.suf}>lru／lfu／ttl</b>怎麼比
        </div>
      </div>

      <Ending
        palette={palette}
        config={[
          ["maxmemory", "100mb"],
          ["maxmemory-policy", "allkeys-lru"],
        ]}
        subhead="先收藏，下次 Redis 爆記憶體就用它"
      />
    </>
  );
}

/** 一段可見區間：tin 淡入上移、tout 淡出；多段可以串成同一條 track */
const span = (tin: number, tout: number): Keys => [
  [tin, { o: 0, y: 30 }],
  [tin + 0.5, { o: 1, y: 0 }],
  [tout, { o: 1, y: 0 }],
  [tout + 0.4, { o: 0, e: "in" }],
];

/** 由左往右長出來（長條），tout 收回去 */
const grow = (tin: number, tout: number): Keys => [
  [tin, { cw: 0 }],
  [tin + 0.7, { cw: 100, e: "inOut" }],
  [tout, { cw: 100 }],
  [tout + 0.4, { cw: 0, e: "in" }],
];

/** 被刪掉之後在 back 回到原位，下一回合重新比 */
const evictBack = (t: number, back: number): Keys => [
  ...evict(t),
  [back, { o: 0, y: 0, s: 1 }],
  [back + 0.4, { o: 1 }],
];

/** 一列進場 */
const rowIn = (i: number): Keys => [
  [0.6 + i * 0.12, { o: 0, y: 40, s: 1 }],
  [1.1 + i * 0.12, { o: 1, y: 0 }],
];
/** 最後一幕：快取框清空 */
const clear = (i: number): Keys => [
  [TRAP + 1.8 + i * 0.1, { o: 1 }],
  [TRAP + 2.3 + i * 0.1, { o: 0, e: "in" }],
];

function build(root: HTMLElement, tl: Timeline) {
  const q = (name: string) => root.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  const qa = (name: string) => [...root.querySelectorAll<HTMLElement>(`[data-r="${name}"]`)];
  const ov = q("ov");
  const rel = measurer(q("stage"));
  const rowRect = (i: number) => rel(q(`row${i}`));

  const ring = (r: Rect, bad = false) =>
    tl.create(ov, `${p.ring} ${bad ? p.bad : ""}`, {
      left: px(r.x - 9),
      top: px(r.y - 9),
      width: px(r.w + 18),
      height: px(r.h + 18),
      borderRadius: "24px",
    });
  /** 標籤放在右上方，不蓋住 key 名；壓在紅框的上緣之上 */
  const tag = (r: Rect, text: string, bad = false) =>
    tl.create(
      ov,
      `${p.tag} ${bad ? p.bad : ""}`,
      { left: px(r.x + r.w - 160), top: px(r.y - 30) },
      text,
    );
  /** 這一回合刪掉誰：先畫紅框、再畫紅色的原因標籤（後建的疊在上面，框線不會切過字） */
  const victim = (i: number, why: string, at: number) => {
    tl.track(ring(rowRect(i), true), pop(at, at + 0.8));
    tl.track(tag(rowRect(i), why, true), pop(at - 0.8, at + 0.8));
  };

  /* ================= 時間軸 ================= */
  tl.track(q("header"), [
    [0, { o: 0, x: -40 }],
    [0.5, { o: 1, x: 0 }],
  ]);

  // 策略名稱與兩個框：分兩半那一幕讓位，表格那一幕收掉
  tl.track(q("policy"), [...span(0.3, SPLIT - 0.4), ...span(R0 - 0.2, TABLE_AT - 0.4)]);
  tl.track(q("boxCache"), [...span(0.5, SPLIT - 0.4), ...span(R0 - 0.2, TABLE_AT - 0.4)]);
  // 不能丟的框：volatile 開始之後變暗，因為它不在候選範圍裡
  tl.track(q("boxKeep"), [
    ...span(0.4, SPLIT - 0.4),
    [R0 - 0.2, { o: 0, y: 30 }],
    [R0 + 0.3, { o: 1, y: 0 }],
    [R1 + 1.2, { o: 1 }],
    [R1 + 1.6, { o: 0.35 }],
    [TABLE_AT - 0.4, { o: 0.35 }],
    [TABLE_AT, { o: 0, e: "in" }],
  ]);
  POLICIES.forEach((policy) => tl.track(q(`pol-${policy}`), policyKeys(POLICY_AT, policy)));

  // 正在講的那一半底下亮起來：先範圍（前半）、再規則（後半）
  tl.track(q("hlpre-allkeys-lru"), pop(R0 + 0.4, R0_RULE - 0.2));
  tl.track(q("hlsuf-allkeys-lru"), pop(R0_RULE + 0.2, R1 - 0.6));
  tl.track(q("hlpre-volatile-lru"), [
    ...pop(R1 + 0.6, R1_RULE - 0.2),
    ...pop(TRAP + 0.6, TABLE_AT - 0.8),
  ]);
  tl.track(q("hlsuf-volatile-lru"), pop(R1_RULE + 0.2, R2 - 0.6));
  tl.track(q("hlsuf-volatile-ttl"), pop(R2 + 0.6, TRAP - 0.6));

  // 範圍：框在候選範圍裡，外框就換成範圍的顏色
  tl.track(q("onKeep"), pop(R0 + 1.2, R1 + 1.2));
  tl.track(q("onCache"), pop(R0 + 1.3, TRAP + 1.6));
  tl.track(tag(rel(q("boxKeep")), "不會被刪"), pop(R1 + 1.8, TABLE_AT - 0.8));

  /* ---------- 1. 痛點：設定檔被刪掉了 ---------- */
  tl.show(q("c1"), 0.1, SPLIT - 0.6);
  tl.track(ring(rowRect(CONFIG), true), pop(2.4, 3.2));
  tl.track(
    tl.create(
      ov,
      p.mark,
      { left: px(rowRect(CONFIG).x + rowRect(CONFIG).w - 18), top: px(rowRect(CONFIG).y - 18) },
      X_ICON,
    ),
    pop(3.6, SPLIT - 0.6),
  );
  tl.track(tag(rowRect(CONFIG), "設定檔不見了", true), pop(3.8, SPLIT - 0.6));

  /* ---------- 2. 策略名稱分兩半 ---------- */
  tl.show(q("c2"), SPLIT, R0 - 0.4);
  tl.show(q("split"), SPLIT + 0.2, R0 - 0.6, { from: { o: 0, s: 0.9 } });
  const rise = { from: { o: 0, y: 20 }, to: { o: 0 } };
  tl.show(q("labL"), SPLIT + 1.4, R0 - 0.6, rise);
  tl.show(q("labR"), SPLIT + 2.8, R0 - 0.6, rise);
  tl.show(q("optL"), SPLIT + 4.2, R0 - 0.6, rise);
  tl.show(q("optR"), SPLIT + 4.6, R0 - 0.6, rise);

  /* ---------- 3. 三回合 ---------- */
  // 規則：lru 的回合長出「多久沒用」，ttl 的回合換成「剩多久過期」
  ROWS.forEach((_, i) => {
    tl.track(q(`idle${i}`), grow(R0_RULE + 0.6 + i * 0.25, R2 + 1.0));
    tl.track(q(`ttl${i}`), grow(R2 + 1.8 + i * 0.25, TRAP + 1.0));
  });

  // allkeys-lru：兩個框都能挑，config:site 最久沒用
  tl.show(q("r0a"), R0, R0_RULE - 0.2);
  tl.show(q("r0b"), R0_RULE, R1 - 0.4);
  victim(CONFIG, "最久沒用", V0);

  // volatile-lru：不能丟的框上鎖，快取框裡 cache:list 最久沒用
  tl.show(q("r1a"), R1, R1_RULE - 0.2);
  tl.show(q("r1b"), R1_RULE, R2 - 0.4);
  victim(LIST, "快取裡最久沒用", V1);

  // volatile-ttl：範圍不變，比的東西換成剩多久過期，cache:rank 最快
  tl.show(q("r2"), R2, TRAP - 0.4);
  victim(RANK, "最快過期", V2);

  /* ---------- 4. 沒設 TTL：快取框空了，volatile 沒東西可刪 ---------- */
  tl.show(q("trap"), TRAP, TABLE_AT - 0.6);
  tl.show(q("empty"), TRAP + 2.4, TABLE_AT - 0.6, { from: { o: 0, s: 0.9 } });
  const set = q("set");
  tl.show(set, TRAP + 3.4, TRAP + 5.4, { from: { o: 0, x: -40 }, to: { o: 0, x: 40 } });
  tl.track(tl.create(set, p.mark, { right: "-18px", top: "-18px" }, X_ICON), pop(TRAP + 4.4));
  tl.show(q("err"), TRAP + 5.6, TABLE_AT - 0.6, { from: { o: 0, x: -40 } });

  // 每一列只能有一條 track：進場、各回合被刪又回來、最後快取框清空，都寫在同一串
  tl.track(q(`row${CONFIG}`), [
    ...rowIn(CONFIG),
    ...evictBack(3.2, SPLIT),
    ...evictBack(V0 + 0.8, R1),
  ]);
  tl.track(q(`row${SESSION}`), [...rowIn(SESSION), ...clear(SESSION)]);
  tl.track(q(`row${LIST}`), [...rowIn(LIST), ...evictBack(V1 + 0.8, R2), ...clear(LIST)]);
  tl.track(q(`row${RANK}`), [...rowIn(RANK), ...evictBack(V2 + 0.8, TRAP), ...clear(RANK)]);

  /* ---------- 5. 怎麼選：表格 → 對回兩集演過的 → 三個推薦 ---------- */
  const T = TABLE_AT;
  const tableEnd = RECAP_AT - 0.4;
  tl.show(q("c8"), T, tableEnd);
  qa("trow").forEach((row, i) =>
    tl.show(row, T + 0.6 + i * 0.3, tableEnd, { from: { o: 0, y: 30 } }),
  );
  const table = q("table");
  const relT = measurer(table);
  const cellRing = (policy: string) => {
    const r = relT(q(`cell-${policy}`));
    return tl.create(table, p.ring, {
      left: px(r.x - 8),
      top: px(r.y - 8),
      width: px(r.w + 16),
      height: px(r.h + 16),
      borderRadius: "24px",
    });
  };
  // 表格出齊後停 2 秒，再把演過的格子一格一格框起來
  SEEN.forEach((policy, n) => tl.track(cellRing(policy), pop(T + 5.0 + n * 0.45, T + 8.4)));
  tl.show(q("hint0"), T + 5.0, T + 8.4, { from: { o: 0, x: 60 }, to: { o: 0, x: -60 } });
  // 三個推薦，每個 4 秒
  PICKS.forEach((pick, i) => {
    const from = T + 9.0 + i * 4.0;
    tl.track(cellRing(pick.policy), pop(from, from + 3.8));
    tl.show(q(`pick${i}`), from + 0.2, from + 3.8, { from: { o: 0, x: 60 }, to: { o: 0, x: -60 } });
  });

  /* ---------- 6. 回顧 + 結尾 ---------- */
  tl.show(q("c9"), RECAP_AT, END - 0.4);
  [0, 1].forEach((i) =>
    tl.show(q(`recap${i}`), RECAP_AT + 0.8 + i * 0.8, END - 0.4, { from: { o: 0, x: 60 } }),
  );
  tl.show(q("summary"), END, null, { d: 0.6, from: { o: 0, s: 0.85 } });
  tl.show(q("cta"), END + 0.4, null, { d: 0.6 });
}

export const redisAllkeysVolatile: ReelDefinition = {
  id: "redis-allkeys-volatile",
  title: "Redis 哪些 key 可以刪：allkeys 和 volatile",
  handle: "@leo.web.dev",
  series: "後端小知識",
  tag: "allkeys / volatile",
  theme: "light",
  duration: 85,
  poster: 32,
  Scene,
  build,
  music: {
    style: "lofi",
    drop: 30,
    cues: [
      ...[3.2, TRAP + 4.4, TRAP + 5.7].map((at) => ({ kind: "bonk" as const, at })),
      ...[SPLIT, R0, R0_RULE, R1, R1_RULE, R2, TRAP, TABLE_AT, RECAP_AT, END].map((at) => ({
        kind: "whoosh" as const,
        at,
      })),
      // 策略翻牌
      ...POLICY_AT.slice(1).map(([at]) => ({ kind: "chime" as const, at: at + 0.3, note: 76 })),
      // 三回合各刪掉一個
      ...[V0, V1, V2].map((at) => ({ kind: "chime" as const, at: at + 0.8, note: 84 })),
      ...PICKS.map((_, i) => ({ kind: "chime" as const, at: TABLE_AT + 9.2 + i * 4.0, note: 84 })),
      { kind: "chime", at: END + 0.1, note: 81 },
      { kind: "chime", at: END + 0.25, note: 88 },
    ],
  },
};
