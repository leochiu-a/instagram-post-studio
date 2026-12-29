import { respond } from "@/lib/post-api";
import { threadsFiles } from "@/lib/threads/files";
import { growthFiles } from "@/lib/threads/growth-files";
import type { Growth } from "@/lib/threads/types";

export const GET = () =>
  respond(async () => {
    const [followers, experiments, posts] = await Promise.all([
      growthFiles.followers(),
      growthFiles.experiments(),
      threadsFiles.list(),
    ]);
    return Response.json({
      followers,
      experiments,
      postedAt: posts.map(({ postedAt }) => postedAt),
    } satisfies Growth);
  });
