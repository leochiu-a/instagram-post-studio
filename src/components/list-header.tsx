import type { ReactNode } from "react";

/** Instagram 各清單頁的標題列：左邊是哪一頁和輸出規格，右邊放那一頁的主要動作 */
export function ListHeader({
  title,
  spec,
  children,
}: {
  title: string;
  spec: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 px-4">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="text-base font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground hidden font-mono text-[0.7rem] tracking-wider tabular-nums sm:block">
          {spec}
        </p>
      </div>
      {children}
    </header>
  );
}
