"use client";

import { type ComponentProps, useSyncExternalStore } from "react";
import { onFilesChanged } from "@/lib/file-changes";

/** 圖片上次改動的時間，空字串是開頁之後還沒改過 */
let changedAt = "";

function subscribe(listener: () => void) {
  return onFilesChanged("images", () => {
    changedAt = String(Date.now());
    listener();
  });
}

/**
 * 貼文的圖。重新輸出的圖檔名不變，瀏覽器不會自己重抓，
 * 所以圖片資料夾有改動時在網址後面加上時間。存進貼文的網址不變。
 */
export function PostImage({ src, alt, ...props }: ComponentProps<"img"> & { src: string }) {
  const version = useSyncExternalStore(
    subscribe,
    () => changedAt,
    () => "",
  );
  const stamped = version && src.startsWith("/post-images/") ? `${src}?v=${version}` : src;
  return <img src={stamped} alt={alt} {...props} />;
}
