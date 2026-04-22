import type { CachedWorkspace } from "./cache";

function joinWorkspacePath(workspaceUrl: string, suffix: string): string {
  return `${workspaceUrl.replace(/\/+$/, "")}/${suffix}`;
}

export function getWorkspaceUrls(workspace: CachedWorkspace): {
  workspace: string;
  runs: string;
  variables: string;
  states: string;
} {
  return {
    workspace: workspace.workspaceUrl,
    runs: joinWorkspacePath(workspace.workspaceUrl, "runs"),
    variables: joinWorkspacePath(workspace.workspaceUrl, "variables"),
    states: joinWorkspacePath(workspace.workspaceUrl, "states"),
  };
}
