import { join } from "node:path";
import { isCount, isDay, isRecord, isText } from "./checks";
import { shiftDay } from "./growth";
import { readJson, withLock, writeJson } from "./json-file";
import type { Experiment, FollowerDay } from "./types";

const FOLLOWERS_FILE = "content/threads/followers.json";
const EXPERIMENTS_FILE = "content/threads/experiments.json";

const isFollowerDay = (row: unknown): row is FollowerDay =>
  isRecord(row) && isDay(row.date) && isCount(row.followers);

/** 至少一週：一週裡每天的流量不一樣，太短會剛好只量到週末 */
const MIN_DAYS = 7;

function parseExperiment(value: unknown): Experiment {
  if (!isRecord(value)) throw new Error("實驗要是一個 JSON 物件");
  const { question, change, startsOn, days } = value;
  const invalid: string[] = [];
  if (!isText(question)) invalid.push("question");
  if (!isText(change)) invalid.push("change");
  if (!isDay(startsOn)) invalid.push("startsOn（要像 2026-12-29）");
  if (!isCount(days) || days < MIN_DAYS) invalid.push(`days（至少 ${MIN_DAYS}）`);
  if (invalid.length > 0) throw new Error(`這些欄位不對：${invalid.join("、")}`);
  return { question, change, startsOn, days } as Experiment;
}

export function createGrowthFiles(root: string) {
  const followersPath = join(root, FOLLOWERS_FILE);
  const experimentsPath = join(root, EXPERIMENTS_FILE);
  const followers = () => readJson<FollowerDay[]>(followersPath, []);
  const experiments = () => readJson<Experiment[]>(experimentsPath, []);

  return {
    /** 每天的總追蹤數，舊的在前 */
    followers,
    /** 做過的實驗，新的在前 */
    experiments,

    /** 併進這次收到的，同一天的用新的。洞察頁只看得到最近 30 天，舊的要留著 */
    addFollowers: (rows: unknown[]) =>
      withLock(followersPath, async () => {
        const wrong = rows.find((row) => !isFollowerDay(row));
        if (wrong !== undefined)
          throw new Error(`這一天不對：${JSON.stringify(wrong)}，要有 date 與 followers`);
        const byDay = new Map(
          [...(await followers()), ...(rows as FollowerDay[])].map((row) => [
            row.date,
            { date: row.date, followers: row.followers },
          ]),
        );
        const sorted = [...byDay.values()].toSorted((a, b) => a.date.localeCompare(b.date));
        await writeJson(followersPath, sorted);
        return sorted;
      }),

    /** 開始一個新的實驗。一次只能跑一個，不然不知道是哪個改變有用 */
    addExperiment: (value: unknown) =>
      withLock(experimentsPath, async () => {
        const experiment = parseExperiment(value);
        const saved = await experiments();
        const last = saved.at(0);
        if (last && experiment.startsOn < shiftDay(last.startsOn, last.days))
          throw new Error(
            `「${last.question}」要到 ${shiftDay(last.startsOn, last.days - 1)} 才結束，一次只跑一個`,
          );
        await writeJson(experimentsPath, [experiment, ...saved]);
        return experiment;
      }),
  };
}

export const growthFiles = createGrowthFiles(process.cwd());
