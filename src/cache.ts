import * as fs from "fs";
import * as path from "path";

export interface CachedWorkspace {
  id: string;
  workspaceId: string;
  name: string;
  organization: string;
  projectName: string | null;
  remoteId: string;
  remoteLabel: string;
  remoteHost: string;
  remoteType: "tfc" | "tfe";
  workspaceUrl: string;
  terraformVersion: string | null;
  executionMode: string | null;
  description: string | null;
  updatedAt: string | null;
}

export function readCache(cachePath: string): CachedWorkspace[] {
  try {
    const raw = fs.readFileSync(cachePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function writeCache(cachePath: string, workspaces: CachedWorkspace[]): void {
  const dir = path.dirname(cachePath);
  fs.mkdirSync(dir, { recursive: true });

  const tmpPath = cachePath + ".tmp";
  fs.writeFileSync(tmpPath, JSON.stringify(workspaces, null, 2));
  fs.renameSync(tmpPath, cachePath);
}
