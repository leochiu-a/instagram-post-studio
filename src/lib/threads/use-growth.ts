import type { Growth } from "./types";
import { useThreadsData } from "./use-threads-data";

/** 追蹤數與實驗。null 是還在讀 */
export function useGrowth() {
  const { data, error } = useThreadsData<Growth>("/api/threads/growth");
  return { growth: data ?? null, error };
}
