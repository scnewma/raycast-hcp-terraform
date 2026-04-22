import { execFileSync } from "child_process";
import * as fs from "fs";

const FZF_PATHS = ["/opt/homebrew/bin/fzf", "/usr/local/bin/fzf"];

export function findFzf(): string | null {
  for (const candidate of FZF_PATHS) {
    if (fs.existsSync(candidate)) return candidate;
  }

  try {
    const resolved = execFileSync("which", ["fzf"], { encoding: "utf-8" }).trim();
    if (resolved && fs.existsSync(resolved)) return resolved;
  } catch {
    // ignore
  }

  return null;
}

export function fzfFilter(query: string, candidates: string[]): string[] {
  if (candidates.length === 0) return [];

  const fzfPath = findFzf();
  if (!fzfPath) {
    throw new Error("fzf not found");
  }

  if (!query) return candidates;

  const input = candidates.join("\n");

  try {
    const result = execFileSync(fzfPath, ["--filter", query], {
      input,
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024,
    });
    return result.trim().split("\n").filter(Boolean);
  } catch (error: unknown) {
    if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 1) {
      return [];
    }
    throw error;
  }
}
