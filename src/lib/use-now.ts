import { useEffect, useState } from "react";

/** 現在幾點，每半分鐘更新：頁面會一直開著等時間到，也會開過半夜 */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
