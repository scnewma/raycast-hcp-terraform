# PRD: Terraform Workspace Finder

## Introduction

Build a Raycast extension command that lets users fuzzy find and open Terraform workspaces across both Terraform Cloud (`app.terraform.io`) and one or more custom Terraform Enterprise (TFE) instances. Each configured remote must have its own explicitly configured list of organizations to query; there is no single global organization list shared across remotes. This is required because the same workspace names may exist on multiple remotes. The command should mirror the behavior of the existing GitHub repository finder reference: cache results locally, use `fzf` for fuzzy matching, apply frecency-based ranking, and refresh the cache in the background.

The problem this solves is that users often know part of a workspace name but not the exact organization, project, or remote system where it lives. Opening the correct workspace through the web UI is slower than a single Raycast search.

## Goals

- Provide instant (<100ms perceived) fuzzy search across cached workspaces from all configured remotes.
- Combine Terraform Cloud and custom TFE workspace results into one command.
- Scope each remote to its own user-defined list of organizations so refreshes stay intentional, predictable, and unambiguous when names overlap across remotes.
- Prioritize workspaces using a frecency algorithm so commonly used workspaces rise to the top.
- Refresh cached workspaces automatically once per day in the background.
- Make duplicate workspace names easy to distinguish by showing remote system, organization, and project metadata.

## User Stories

### US-001: Configure remotes, tokens, and organization lists

**Description:** As a user, I want to configure Terraform Cloud and custom TFE remotes in Raycast preferences, including which organizations belong to each remote, so the extension knows which APIs to query without editing code.

**Tests first:**

- [ ] `package.json` defines the preference fields needed to configure remote connection data.
- [ ] Unit test: `parsePreferences()` returns a normalized list of remote configs from the raw Raycast preference values.
- [ ] Unit test: `parsePreferences()` trims organization names and removes empty entries.
- [ ] Unit test: `validatePreferences()` returns an error when no remotes are configured.
- [ ] Unit test: `validatePreferences()` returns an error when a remote is missing a label, base URL, token, or org list.
- [ ] Unit test: `validatePreferences()` passes when at least one valid remote is configured.

**Then implement:**

- [ ] Extension preferences support configuring `app.terraform.io` and one or more custom TFE instances.
- [ ] Each remote config includes: human-readable label, base URL, token source or token field, and that remote's own list of organization names to query.
- [ ] The configuration model does not rely on one global org list shared by all remotes.
- [ ] Preferences parsing normalizes base URLs and organization lists.
- [ ] Preferences validation blocks execution with a helpful error message when configuration is incomplete.
- [ ] All tests pass, typecheck/lint clean.

**Manual verification:** Open the extension in Raycast with no configuration and confirm it shows a clear configuration error. Add one Terraform Cloud remote and one custom TFE remote with org lists and confirm validation passes.

---

### US-002: Fetch and cache workspaces from configured remotes

**Description:** As a user, I want the extension to fetch workspaces from every configured organization on every configured remote and store them on disk so search is instant after caching.

**Tests first:**

- [ ] Unit test: `fetchOrgWorkspaces(remote, org)` constructs the correct API endpoint from the configured base URL and calls the correct workspace list endpoint for that remote and organization.
- [ ] Unit test: pagination is followed until all pages are fetched.
- [ ] Unit test: the remote API URL is derived from the configured base URL rather than assuming `app.terraform.io`.
- [ ] Unit test: cached workspace shape matches the expected schema.
- [ ] Unit test: `readCache()` returns an empty array when the cache file does not exist.
- [ ] Unit test: `writeCache()` writes valid JSON and `readCache()` round-trips it.
- [ ] Integration test: fetching two remotes with overlapping workspace names preserves distinct records in the final cache.
- [ ] Integration test: fetching multiple orgs on one remote combines all workspaces into one cache result.

**Then implement:**

- [ ] On first launch or empty cache, the extension fetches workspaces from every configured org on every configured remote.
- [ ] The fetch layer handles pagination for large orgs.
- [ ] Each cached workspace includes at minimum: stable id, workspace name, organization, project name if available, remote label, remote host, remote type (`tfc` or `tfe`), workspace URL, Terraform version if available, and execution mode if available.
- [ ] Cache is written to disk in the Raycast extension support directory.
- [ ] Distinct workspaces with the same name from different remotes or organizations are preserved as separate records.
- [ ] If refresh fails, the extension keeps the last known good cache intact.
- [ ] All tests pass, typecheck/lint clean.

**Manual verification:** Configure a real Terraform Cloud org and a real custom TFE org. Open the extension and confirm the loading state appears, then workspaces from both systems are present. Inspect the cache file on disk and verify that remote label, org, and URL fields are populated.

---

### US-003: Refresh cache in the background once per day

**Description:** As a user, I want the cache to refresh automatically once per day in the background so I do not have to manually refresh to keep results current.

**Tests first:**

- [ ] Unit test: `refreshCache()` writes to a temporary file and renames it atomically.
- [ ] Unit test: if refresh fails for any remote or org, the existing cache file is left unchanged.
- [ ] Verify: `package.json` defines a separate `no-view` background refresh command with `"interval": "1d"`.

**Then implement:**

- [ ] A separate background command is defined for scheduled refresh.
- [ ] The background command reuses the same fetch and cache logic as the interactive search command.
- [ ] Background refresh fetches all configured orgs from all configured remotes and atomically replaces the cache file.
- [ ] If refresh fails, the extension logs the error and preserves the stale cache.
- [ ] All tests pass, typecheck/lint clean.

**Manual verification:** Run the background refresh command manually in Raycast dev tools. Confirm the cache file timestamp updates after a successful run. Simulate a failing remote and confirm the previous cache remains readable.

---

### US-004: Fuzzy search workspaces with `fzf`

**Description:** As a user, I want to fuzzy search cached workspaces using `fzf` so matching is fast and behaves like my terminal workflow.

**Tests first:**

- [ ] Unit test: `findFzf()` returns the `fzf` binary path from known locations or PATH.
- [ ] Unit test: `findFzf()` returns null when `fzf` is not installed.
- [ ] Integration test: `fzfFilter("net", candidates)` shells out to `fzf --filter` and returns matches in ranked order.
- [ ] Integration test: empty query returns all candidates.
- [ ] Integration test: unmatched query returns an empty array.

**Then implement:**

- [ ] The extension shells out to `fzf --filter` for matching rather than relying on Raycast filtering.
- [ ] Search candidates are built from cached workspace data.
- [ ] Search candidates include workspace name, organization, project when available, and remote label so overlapping names can still be found and disambiguated.
- [ ] Results update as the user types.
- [ ] If `fzf` is missing, the extension shows an error message with install instructions.
- [ ] All tests pass, typecheck/lint clean.

**Manual verification:** Open the extension and search by partial workspace name. Confirm the intended workspace appears quickly. Search using an org or remote label token and confirm the results narrow correctly. Temporarily hide `fzf` and confirm the error message appears.

---

### US-005: Rank search results by frecency

**Description:** As a user, I want workspaces I use frequently and recently to appear higher in results so my common workflows are prioritized.

**Tests first:**

- [ ] Unit test: `computeFrecencyScore()` with a single access 30 minutes ago returns 16.
- [ ] Unit test: `computeFrecencyScore()` with accesses across multiple age buckets returns the correct weighted sum.
- [ ] Unit test: `computeFrecencyScore()` with no accesses returns 0.
- [ ] Unit test: `recordAccess()` appends a timestamp for a workspace key and persists it.
- [ ] Unit test: `pruneAccessLog()` removes entries older than 90 days.
- [ ] Unit test: `rankByFrecency(fzfResults, accessLog)` sorts by frecency score descending while preserving `fzf` order as the tiebreaker.
- [ ] Unit test: workspaces with score 0 remain below workspaces with any positive score.

**Then implement:**

- [ ] Each workspace open action records a timestamped access event.
- [ ] Frecency data is stored in a separate JSON file from the workspace cache.
- [ ] Frecency keys are stable across refreshes and unique across remotes.
- [ ] Scoring buckets follow the same scheme as the reference extension: last hour = 16x, last day = 8x, last week = 4x, last 2 weeks = 2x, older = 1x.
- [ ] Search results from `fzf` are re-ranked by frecency score before display.
- [ ] Access log entries older than 90 days are pruned periodically.
- [ ] All tests pass, typecheck/lint clean.

**Manual verification:** Open one workspace multiple times, then search again and confirm it ranks above otherwise similar matches.

---

### US-006: Display disambiguating workspace metadata in the list

**Description:** As a user, I want each result to show workspace name plus enough metadata to tell similarly named workspaces apart.

**Tests first:**

- [ ] Unit test: `formatWorkspaceListItem(workspace)` returns title = workspace name.
- [ ] Unit test: `formatWorkspaceListItem(workspace)` returns subtitle including remote label or host.
- [ ] Unit test: subtitle includes organization and project when project data is present.
- [ ] Unit test: formatting gracefully omits project when project data is null.
- [ ] Unit test: accessories include Terraform version when present.
- [ ] Unit test: accessories include execution mode when present.

**Then implement:**

- [ ] List item title = workspace name.
- [ ] List item subtitle visibly identifies the remote system so users can distinguish Terraform Cloud from custom TFE instances.
- [ ] Subtitle also includes organization and project context when available.
- [ ] Preferred subtitle format is `<remote label> / <organization> / <project>` with a graceful fallback when project is unavailable.
- [ ] Accessories may show Terraform version and execution mode when available in cached data.
- [ ] Detail panel may show additional workspace metadata if it improves clarity without clutter.
- [ ] All tests pass, typecheck/lint clean.
- [ ] Verify in browser using dev-browser skill.

**Manual verification:** Open the extension with duplicate workspace names that exist on different remotes or in different orgs. Confirm the subtitle makes the correct target obvious at a glance.

---

### US-007: Open the selected workspace in the browser

**Description:** As a user, I want pressing Enter on a result to open the correct Terraform workspace in my browser so I can immediately continue working.

**Tests first:**

- [ ] Unit test: `getWorkspaceUrl(workspace)` returns the correct browser URL for Terraform Cloud workspaces.
- [ ] Unit test: `getWorkspaceUrl(workspace)` returns the correct browser URL for custom TFE workspaces.
- [ ] Unit test: browser URL generation respects the configured host and does not hardcode `app.terraform.io`.
- [ ] Unit test: selecting a workspace records a frecency access event.

**Then implement:**

- [ ] Primary action (Enter) opens the selected workspace in the default browser.
- [ ] The URL comes from cached API data or a deterministic URL builder that uses the correct remote host.
- [ ] Opening a workspace records a frecency access event.
- [ ] If a URL cannot be determined, the extension shows a user-facing error instead of doing nothing.
- [ ] All tests pass, typecheck/lint clean.

**Manual verification:** Select a Terraform Cloud workspace and a custom TFE workspace and confirm each opens on the correct host.

---

### US-008: Manually refresh the cache from the command UI

**Description:** As a user, I want to manually trigger a refresh so I can get new workspace results immediately without waiting for the next scheduled run.

**Tests first:**

- [ ] Unit test: manual refresh reuses the same `refreshCache()` implementation as background refresh.
- [ ] Unit test: after a successful manual refresh, `readCache()` returns updated data.

**Then implement:**

- [ ] A `Refresh Cache` action is available from the action panel and empty state.
- [ ] Triggering refresh shows a loading toast.
- [ ] On success, the cache file is replaced and the list updates in place.
- [ ] On success, a toast reports how many workspaces were cached.
- [ ] On failure, a toast shows the error and keeps the previous cache.
- [ ] All tests pass, typecheck/lint clean.
- [ ] Verify in browser using dev-browser skill.

**Manual verification:** Trigger manual refresh from the action panel. Confirm the loading toast appears, then a success toast with the total workspace count. Verify newly added workspaces appear after refresh.

## Functional Requirements

- FR-1: The extension must support searching workspaces from both `app.terraform.io` and one or more custom TFE instances in one combined result list.
- FR-2: The extension must allow users to configure multiple remotes in Raycast preferences.
- FR-3: Each configured remote must include a human-readable label, base URL, authentication token details, and that remote's own list of organization names.
- FR-4: The configuration model must not use a single global organization list shared across remotes.
- FR-5: Organization scoping is per remote; the same organization name on different remotes must be treated as distinct sources.
- FR-6: The extension must fetch workspaces from every configured organization on every configured remote.
- FR-7: The extension must follow API pagination until all workspace pages are fetched.
- FR-8: Cached workspace data must include fields required for search, display, browser opening, and frecency tracking.
- FR-9: Cached workspace data must include a stable unique key that does not collide across remotes.
- FR-10: The interactive search command must read from local cache first and only block on network fetch when no cache exists.
- FR-11: Search matching must use `fzf --filter` instead of Raycast's built-in filtering.
- FR-12: Search candidates passed to `fzf` must include workspace name plus organization, project when available, and remote label.
- FR-13: Empty search must show all cached workspaces ranked by frecency.
- FR-14: Search results must be re-ranked by frecency score after fuzzy matching completes.
- FR-15: Frecency data must be persisted to disk separately from the workspace cache.
- FR-16: The primary action for a result must open the workspace in the browser.
- FR-17: Each result must visibly show the remote system in the subtitle or equivalent always-visible metadata.
- FR-18: Each result must also show organization and project context when available.
- FR-19: Duplicate workspace names across remotes or orgs must remain separate entries in the result list.
- FR-20: The extension must provide a manual refresh action in the interactive command.
- FR-21: The extension must provide a separate background refresh command with a daily interval.
- FR-22: Cache writes must be atomic so failed refreshes do not corrupt the previous cache.
- FR-23: If `fzf` is unavailable, the extension must show a clear installation error message.

## Non-Goals

- No actions for runs, plans, applies, variables, state versions, cost estimates, or workspace settings.
- No creating, editing, deleting, locking, or unlocking workspaces.
- No filtering by run status, tags, team access, or other advanced workspace facets in v1.
- No support for opening local Terraform code directories from search results.
- No webhook-based or real-time cache invalidation.
- No cross-instance deduplication beyond preserving distinct workspace records.

## Design Considerations

- Match the interaction style of the reference GitHub repository finder as closely as possible so the extension feels familiar.
- Use Raycast's standard `List` component and keep the UI minimal.
- Use the workspace name as the primary title.
- Subtitle or other immediately visible metadata must answer: "Which remote is this from?"
- Prefer subtitle structure that makes duplicates easy to scan, for example: `<remote label> / <organization> / <project>`.
- Use Raycast toasts for refresh status, success, and errors.
- The command should remain useful even when project name, Terraform version, or execution mode is missing from some API responses.
- `project`, `terraformVersion`, and `executionMode` are optional metadata in v1; use them when present and fall back gracefully when absent.
- Prefer a JSON-based Raycast preference model for remote configuration so the extension can support an arbitrary number of remotes without changing the manifest.

## Technical Considerations

- Raycast extensions are TypeScript/React, so all implementation should be in TypeScript using the Raycast API.
- The existing `package.json` currently defines `search-workspaces` as a `no-view` command; implementation will likely need a view-based search command plus a separate `no-view` refresh command.
- The command structure should mirror the reference extension in `../github-repositories`, especially around cache reading, `fzf` integration, frecency storage, and refresh flow.
- `fzf` should be resolved from common locations such as `/opt/homebrew/bin/fzf`, `/usr/local/bin/fzf`, or PATH because Raycast may not inherit the full shell environment.
- Terraform Cloud and TFE use different hosts but should be normalized into one cached workspace model.
- The Terraform workspace list endpoint is organization-scoped, so the refresh loop must iterate by remote and then by org.
- Pagination behavior must be handled explicitly; large orgs may contain hundreds or thousands of workspaces.
- Browser URLs must preserve the correct host: Terraform Cloud workspaces open on `app.terraform.io`, while TFE workspaces open on their matching custom host.
- API URLs should be derived from the configured base URL rather than stored separately. For example, `https://app.terraform.io` becomes `https://app.terraform.io/api/v2`, and `https://tfe.example.com` becomes `https://tfe.example.com/api/v2`.
- Cache format should be JSON in the Raycast support directory; expected data size is small enough to load quickly in memory.
- Frecency data should live in a separate JSON file keyed by a stable workspace identifier such as remote host + organization + workspace id.
- If project names are not available directly from workspace list responses, the implementation may need follow-up requests or a fallback display strategy.
- Refresh behavior should default to all-or-nothing cache replacement: if any remote/org fetch fails during a refresh, keep the previous cache untouched.
- Recommended preference shape:
  - `remotesConfig`: plain text Raycast preference containing a JSON array of remote objects.
  - `remoteTokens`: secure Raycast password preference containing a JSON object keyed by remote `id`.
  - Each remote object should include: `id`, `label`, `baseUrl`, and `orgs`.
  - Tokens should be looked up by remote `id` so sensitive values are not stored in the plain text config.
- Example `remotesConfig` preference value:

```json
[
  {
    "id": "tfc",
    "label": "Terraform Cloud",
    "baseUrl": "https://app.terraform.io",
    "orgs": ["org-a", "org-b"]
  },
  {
    "id": "corp-tfe",
    "label": "Corp TFE",
    "baseUrl": "https://tfe.example.com",
    "orgs": ["platform", "networking"]
  }
]
```

- Example `remoteTokens` secure preference value:

```json
{
  "tfc": "token-for-tfc",
  "corp-tfe": "token-for-corp-tfe"
}
```

- Validation should ensure every remote in `remotesConfig` has a matching token in `remoteTokens`.

## Success Metrics

- Search results appear in under 100ms for cached workspace data.
- Users can find and open the intended workspace in a few keystrokes.
- Background refresh completes daily without requiring manual intervention.
- Frequently opened workspaces rise into the top results after repeated use.
- Duplicate workspace names across Terraform Cloud and TFE are easy to distinguish from visible metadata.
- The extension remains responsive with combined results from all configured remotes and orgs.

## Open Questions

- None for v1 at this time.
