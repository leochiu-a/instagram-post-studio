import { SuggestionsProvider } from "@/lib/threads/use-suggestions";

export default function ThreadsLayout({ children }: LayoutProps<"/threads">) {
  return <SuggestionsProvider>{children}</SuggestionsProvider>;
}
