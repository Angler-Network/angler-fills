import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The values of `.env.example`, so a test uses what a reader copies into `.env.local`. */
export function readEnvExample(): Record<string, string> {
  const text = readFileSync(fileURLToPath(new URL("../../.env.example", import.meta.url)), "utf8");
  const lines = text.split("\n").filter((line) => line.trim() !== "" && !line.startsWith("#"));
  return Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
}
