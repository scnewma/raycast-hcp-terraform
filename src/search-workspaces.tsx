import { Action, ActionPanel, Detail, getPreferenceValues, Icon, List, showToast, Toast } from "@raycast/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { readCache, type CachedWorkspace } from "./cache";
import { findFzf, fzfFilter } from "./fzf";
import { rankByFrecency, readAccessLog, recordAccess } from "./frecency";
import { getCachePath, getFrecencyPath } from "./paths";
import { parsePreferences, validatePreferences, type RawPreferences } from "./preferences";
import { refreshCache } from "./refresh";
import { buildCandidateLine, formatAccessories, formatWorkspaceListItem } from "./workspace-list-item";
import { getWorkspaceUrls } from "./workspace-urls";

function applyFrecency(workspaces: CachedWorkspace[]): CachedWorkspace[] {
  const accessLog = readAccessLog(getFrecencyPath());
  const ids = workspaces.map((workspace) => workspace.id);
  const ranked = rankByFrecency(ids, accessLog);
  const workspaceMap = new Map(workspaces.map((workspace) => [workspace.id, workspace]));
  return ranked
    .map((id) => workspaceMap.get(id))
    .filter((workspace): workspace is CachedWorkspace => Boolean(workspace));
}

export default function Command() {
  const raw = getPreferenceValues<RawPreferences>();
  const prefs = useMemo(() => parsePreferences(raw), [raw.remotesConfig, raw.remoteTokens]);
  const error = validatePreferences(prefs);

  if (error) {
    return <Detail markdown={`# Configuration Error\n\n${error}\n\nUpdate the extension preferences and try again.`} />;
  }

  const fzfPath = findFzf();
  if (!fzfPath) {
    return (
      <Detail
        markdown={
          "# fzf Not Found\n\nThis extension requires [fzf](https://github.com/junegunn/fzf) to be installed.\n\nInstall it with:\n\n```bash\nbrew install fzf\n```"
        }
      />
    );
  }

  const [allWorkspaces, setAllWorkspaces] = useState<CachedWorkspace[]>([]);
  const [filteredWorkspaces, setFilteredWorkspaces] = useState<CachedWorkspace[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const cachePath = getCachePath();
    const cached = readCache(cachePath);

    if (cached.length > 0) {
      const ranked = applyFrecency(cached);
      setAllWorkspaces(ranked);
      setFilteredWorkspaces(ranked);
      setIsLoading(false);
      return;
    }

    refreshCache(prefs, cachePath, getFrecencyPath())
      .then(() => {
        const fresh = readCache(cachePath);
        const ranked = applyFrecency(fresh);
        setAllWorkspaces(ranked);
        setFilteredWorkspaces(ranked);
      })
      .catch(async (refreshError) => {
        await showToast({
          style: Toast.Style.Failure,
          title: "Failed to load workspaces",
          message: String(refreshError),
        });
      })
      .finally(() => setIsLoading(false));
  }, [prefs]);

  const handleRefreshCache = useCallback(async () => {
    await showToast({ style: Toast.Style.Animated, title: "Refreshing workspaces..." });

    try {
      const count = await refreshCache(prefs, getCachePath(), getFrecencyPath());
      const fresh = readCache(getCachePath());
      const ranked = applyFrecency(fresh);
      setAllWorkspaces(ranked);
      setFilteredWorkspaces(ranked);
      await showToast({ style: Toast.Style.Success, title: `Cached ${count} workspaces` });
    } catch (refreshError) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Failed to refresh workspace cache",
        message: String(refreshError),
      });
    }
  }, [prefs]);

  const onSearchTextChange = useCallback(
    (text: string) => {
      if (!text) {
        setFilteredWorkspaces(applyFrecency(allWorkspaces));
        return;
      }

      const lineToWorkspace = new Map<string, CachedWorkspace>(
        allWorkspaces.map((workspace) => [buildCandidateLine(workspace), workspace]),
      );
      const matchedLines = fzfFilter(text, Array.from(lineToWorkspace.keys()));
      const matchedWorkspaces = matchedLines
        .map((line) => lineToWorkspace.get(line))
        .filter((workspace): workspace is CachedWorkspace => Boolean(workspace));

      const rankedIds = rankByFrecency(
        matchedWorkspaces.map((workspace) => workspace.id),
        readAccessLog(getFrecencyPath()),
      );
      const workspaceMap = new Map(matchedWorkspaces.map((workspace) => [workspace.id, workspace]));
      setFilteredWorkspaces(
        rankedIds
          .map((id) => workspaceMap.get(id))
          .filter((workspace): workspace is CachedWorkspace => Boolean(workspace)),
      );
    },
    [allWorkspaces],
  );

  const emptyActions = (
    <ActionPanel>
      <Action
        title="Refresh Cache"
        icon={Icon.ArrowClockwise}
        shortcut={{ modifiers: ["cmd"], key: "r" }}
        onAction={handleRefreshCache}
      />
    </ActionPanel>
  );

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      throttle
      onSearchTextChange={onSearchTextChange}
      actions={emptyActions}
      searchBarPlaceholder="Search Terraform workspaces"
    >
      {filteredWorkspaces.map((workspace) => {
        const { title, subtitle } = formatWorkspaceListItem(workspace);
        const urls = getWorkspaceUrls(workspace);
        const accessories = formatAccessories(workspace).map((item) => {
          if (item.tag) return { tag: item.tag };
          if (item.text) return { text: item.text };
          return {};
        });
        const track = () => recordAccess(getFrecencyPath(), workspace.id);

        return (
          <List.Item
            key={workspace.id}
            title={title}
            subtitle={subtitle}
            accessories={accessories}
            actions={
              <ActionPanel>
                <Action.OpenInBrowser title="Open Workspace" url={urls.workspace} onOpen={track} />
                <Action.OpenInBrowser
                  title="Open Runs"
                  url={urls.runs}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "r" }}
                  onOpen={track}
                />
                <Action.OpenInBrowser
                  title="Open Variables"
                  url={urls.variables}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "v" }}
                  onOpen={track}
                />
                <Action.OpenInBrowser
                  title="Open States"
                  url={urls.states}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "s" }}
                  onOpen={track}
                />
                <Action.CopyToClipboard
                  title="Copy Workspace URL"
                  content={urls.workspace}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                />
                <Action.CopyToClipboard
                  title="Copy Workspace Name"
                  content={workspace.name}
                  shortcut={{ modifiers: ["cmd"], key: "." }}
                />
                <Action
                  title="Refresh Cache"
                  icon={Icon.ArrowClockwise}
                  shortcut={{ modifiers: ["cmd"], key: "r" }}
                  onAction={handleRefreshCache}
                />
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}
