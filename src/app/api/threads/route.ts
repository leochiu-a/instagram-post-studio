import { respond } from "@/lib/post-api";
import { threadsFiles } from "@/lib/threads/files";

export const GET = () => respond(async () => Response.json(await threadsFiles.list()));
