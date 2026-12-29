import { updateSuggestion } from "@/lib/threads/suggestion-api";
import { suggestionFiles } from "@/lib/threads/suggestion-files";

export async function PATCH(request: Request, ctx: RouteContext<"/api/threads/suggestions/[id]">) {
  return updateSuggestion((await ctx.params).id, request, suggestionFiles);
}
