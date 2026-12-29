import { listSuggestions } from "@/lib/threads/suggestion-api";
import { suggestionFiles } from "@/lib/threads/suggestion-files";

export const GET = () => listSuggestions(suggestionFiles);
