import { environment } from "@raycast/api";
import * as path from "path";

export function getCachePath(): string {
  return path.join(environment.supportPath, "workspaces-cache.json");
}

export function getFrecencyPath(): string {
  return path.join(environment.supportPath, "workspace-frecency.json");
}
