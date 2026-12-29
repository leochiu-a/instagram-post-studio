import { useEffect, useState } from "react";
import { request } from "@/lib/api-client";
import { onFilesChanged } from "@/lib/file-changes";

/** 讀 Threads 的資料，檔案有改動就重讀。data 是 undefined 代表還在讀 */
export function useThreadsData<T>(url: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load = async () => {
      try {
        setData(await request<T>(url));
        setError(null);
      } catch (reason) {
        setError((reason as Error).message);
      }
    };
    void load();
    return onFilesChanged("threads", () => void load());
  }, [url]);
  return { data, error };
}
