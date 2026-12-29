import { badRequest, readJson, respond } from "../post-api";
import { isLocalTime } from "./checks";
import type { createSuggestionFiles, SuggestionChanges } from "./suggestion-files";

type Files = ReturnType<typeof createSuggestionFiles>;

/** 有改的欄位。沒帶的就是沒改，不認得的丟掉 */
function asChanges({ status, draft, publishAt, x }: Record<string, unknown>): SuggestionChanges {
  const changes: SuggestionChanges = {};
  if (status !== undefined) {
    if (status !== "open" && status !== "done" && status !== "skipped")
      badRequest("status 要是 open、done 或 skipped");
    changes.status = status;
  }
  if (draft !== undefined) {
    if (typeof draft !== "string") badRequest("draft 要是字串");
    changes.draft = draft;
  }
  if (publishAt !== undefined) {
    if (typeof publishAt !== "string" || (publishAt !== "" && !isLocalTime(publishAt)))
      badRequest("publishAt 要像 2026-12-30T12:00");
    changes.publishAt = publishAt;
  }
  if (x !== undefined) {
    if (x !== "" && x !== "done" && x !== "skipped") badRequest("x 要是 done、skipped 或空字串");
    changes.x = x;
  }
  return changes;
}

export function listSuggestions(files: Files): Promise<Response> {
  return respond(async () => Response.json(await files.recent()));
}

export function updateSuggestion(id: string, request: Request, files: Files): Promise<Response> {
  return respond(async () =>
    Response.json(await files.update(id, asChanges(await readJson(request)))),
  );
}
