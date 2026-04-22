import { fetchAllWorkspaces } from "./terraform";
import { writeCache } from "./cache";
import { pruneAccessLog } from "./frecency";
import type { ParsedPreferences } from "./preferences";

export async function refreshCache(
  prefs: ParsedPreferences,
  cachePath: string,
  frecencyPath?: string,
): Promise<number> {
  const workspaces = await fetchAllWorkspaces(prefs.remotes);
  writeCache(cachePath, workspaces);

  if (frecencyPath) {
    pruneAccessLog(frecencyPath);
  }

  return workspaces.length;
}
