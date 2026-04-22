import type { CachedWorkspace } from "./cache";

interface Accessory {
  tag?: string;
  text?: string;
}

export function formatWorkspaceListItem(workspace: CachedWorkspace): { title: string; subtitle: string } {
  const subtitleParts = [workspace.remoteLabel, workspace.organization];
  if (workspace.projectName) {
    subtitleParts.push(workspace.projectName);
  }

  return {
    title: workspace.name,
    subtitle: subtitleParts.join(" / "),
  };
}

export function formatAccessories(workspace: CachedWorkspace): Accessory[] {
  const accessories: Accessory[] = [];

  if (workspace.terraformVersion) {
    accessories.push({ tag: workspace.terraformVersion });
  }

  if (workspace.executionMode) {
    accessories.push({ text: workspace.executionMode });
  }

  return accessories;
}

export function buildCandidateLine(workspace: CachedWorkspace): string {
  return [
    workspace.name,
    workspace.organization,
    workspace.projectName || "",
    workspace.remoteLabel,
    workspace.remoteHost,
    workspace.id,
  ].join("\t");
}
