import { respond } from "@/lib/post-api";
import { peerFiles } from "@/lib/threads/peer-files";

export const GET = () => respond(async () => Response.json(await peerFiles.read()));
