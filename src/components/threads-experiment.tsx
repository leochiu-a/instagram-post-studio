import { type ExperimentResult, experimentResult, shiftDay } from "@/lib/threads/growth";
import type { Experiment, FollowerDay } from "@/lib/threads/types";

/** 漲的寫 +，掉的本來就有 - */
const perDay = (value: number | null) =>
  value === null ? "還沒有數字" : `每天 ${value > 0 ? "+" : ""}${value.toFixed(1)}`;

const VERDICT: Record<ExperimentResult["verdict"], string> = {
  running: "跑完再看結果，中間不要換做法。",
  better: "有用，追蹤漲得比之前快，繼續做。",
  worse: "追蹤漲得比之前慢，換一個做法。",
  unclear: "看不出差別，差距還在平常的起伏裡。",
};

const shortDay = (day: string) => day.slice(5).replace("-", "/");

/** 一個實驗：改變什麼、跟之前比漲得快不快 */
export function ExperimentSummary({
  experiment,
  followers,
}: {
  experiment: Experiment;
  followers: FollowerDay[];
}) {
  const { question, change, startsOn, days } = experiment;
  const { before, during, measured, verdict } = experimentResult(experiment, followers);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="font-medium">{question}</p>
        <p className="text-muted-foreground text-sm">{change}</p>
      </div>
      <dl className="grid grid-cols-2 gap-4 text-sm sm:max-w-md">
        <div>
          <dt className="text-muted-foreground">開始前 4 週</dt>
          <dd className="text-lg font-semibold tabular-nums">{perDay(before)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground tabular-nums">
            {shortDay(startsOn)}～{shortDay(shiftDay(startsOn, days - 1))}
          </dt>
          <dd className="text-lg font-semibold tabular-nums">{perDay(during)}</dd>
        </div>
      </dl>
      <p className="text-sm">
        {verdict === "running" && (
          <span className="tabular-nums">
            收到 {measured}／{days} 天的數字。
          </span>
        )}
        {VERDICT[verdict]}
      </p>
    </div>
  );
}
