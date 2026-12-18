import { expect, test } from "@playwright/test";
import { parseAt } from "../src/lib/schedule";

// 本機時間 2026-12-18 10:00
const now = new Date(2026, 11, 18, 10, 0);

test("只寫時間就是今天", () => {
  expect(parseAt("18:00", now)).toEqual(new Date(2026, 11, 18, 18, 0));
});

test("可以指定日期", () => {
  expect(parseAt("2026-12-19 09:30", now)).toEqual(new Date(2026, 11, 19, 9, 30));
});

for (const text of ["09:00", "2026-12-17 18:00"]) {
  test(`已經過了的時間（${text}）不接受`, () => {
    expect(() => parseAt(text, now)).toThrow("已經過了");
  });
}

for (const text of [
  "6pm",
  "25:00",
  "18:60",
  "2026-13-01 18:00",
  "2026-02-30 18:00",
  "明天 18:00",
]) {
  test(`看不懂的時間（${text}）不接受`, () => {
    expect(() => parseAt(text, now)).toThrow("--at");
  });
}
