import { createInterface } from "node:readline/promises";

/** 只有明確輸入 y 才算同意；直接 Enter 或輸入被關掉（Ctrl+D）都不算 */
export async function confirm(
  question: string,
  input: NodeJS.ReadableStream,
  output: NodeJS.WritableStream,
): Promise<boolean> {
  const prompt = createInterface({ input, output });
  const closed = new Promise<string>((resolve) => prompt.once("close", () => resolve("")));
  const answer = await Promise.race([prompt.question(question), closed]);
  prompt.close();
  return answer.trim().toLowerCase() === "y";
}
