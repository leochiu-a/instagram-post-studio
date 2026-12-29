import { MessageCircleIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

/** Threads 各頁共用的外框 */
export function ThreadsMain({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}

export function Section({
  title,
  hint,
  children,
}: {
  title: ReactNode;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** 還沒有東西可以列的時候：正在讀、讀取失敗，或本來就是空的 */
export function NothingYet({
  loading,
  error,
  title,
  hint,
}: {
  loading: boolean;
  error: string | null;
  title: string;
  hint: string;
}) {
  if (loading && !error) {
    return (
      <Empty className="py-24">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Spinner />
          </EmptyMedia>
          <EmptyTitle>讀取中…</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <Empty className="py-24">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MessageCircleIcon />
        </EmptyMedia>
        <EmptyTitle>{error ? "讀取失敗" : title}</EmptyTitle>
        <EmptyDescription>{error ?? hint}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
