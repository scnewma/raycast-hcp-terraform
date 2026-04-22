# HCP Terraform

Raycast extension for quickly searching Terraform workspaces across Terraform Cloud and one or more Terraform Enterprise instances.

It caches workspace metadata locally, uses `fzf` for fast fuzzy matching, and reorders results with frecency so the workspaces you use most often rise to the top.

## What This Repository Is

This repository contains a Raycast extension with two commands:

- `Search Workspaces`: search cached workspaces and open useful workspace pages
- `Refresh Workspace Cache`: refresh the local workspace cache in the background

The extension supports both `app.terraform.io` and custom Terraform Enterprise hosts through a JSON-based remote configuration.

## Features

- Search workspaces across multiple remotes and organizations in one list
- Cache workspace metadata locally for fast repeated searches
- Use `fzf` for matching instead of Raycast's built-in filtering
- Re-rank results with frecency so recently used workspaces show up first
- Open the selected workspace, runs, variables, or states page in the browser
- Copy the workspace URL or workspace name from the action panel
- Refresh the cache manually or let Raycast run the background refresh command daily

## Prerequisites

Before using or developing this extension, make sure you have:

- Raycast installed
- `fzf` installed and available on your machine
- A Terraform Cloud or Terraform Enterprise token with access to the organizations you want to search
- At least one remote configured in the extension preferences
- Node.js and npm if you want to run the extension locally in development

### Install `fzf`

On macOS with Homebrew:

```bash
brew install fzf
```

If you are not using Homebrew, install `fzf` with your platform's package manager and ensure it is available in `PATH`.

## Configuration

Configure the extension in Raycast with these preferences:

- `Remotes Config`: JSON array describing the remotes to query
- `Remote Tokens`: JSON object mapping each remote `id` to its API token

Each remote in `Remotes Config` must include:

- `id`: stable identifier used to look up the token
- `label`: human-readable name shown in search results
- `baseUrl`: base URL for Terraform Cloud or a Terraform Enterprise instance
- `orgs`: array of organization names to query on that remote

Example `Remotes Config` value:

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

Example `Remote Tokens` value:

```json
{
  "tfc": "token-for-tfc",
  "corp-tfe": "token-for-corp-tfe"
}
```

Notes:

- The `Remote Tokens` preference is a Raycast password field and should be used for real tokens
- Every remote in `Remotes Config` must have a matching token in `Remote Tokens`
- The extension derives the API URL automatically from `baseUrl` by appending `/api/v2`
- The extension validates configuration on startup and shows a clear error in Raycast if anything is missing or malformed

## How It Works

- On first launch, or when the cache is empty, the extension fetches workspaces for every configured organization on every configured remote
- Workspace metadata is stored locally in Raycast's support directory
- The background command refreshes that cache once per day
- Searches run against the local cache, then matched results are re-ranked with frecency

## Development

Install dependencies:

```bash
npm install
```

Useful scripts:

```bash
npm run dev
npm run build
npm run lint
npm run fix-lint
```

## Commands

### Search Workspaces

Interactive command for finding cached workspaces. From the action panel you can:

- Open the workspace page
- Open the runs page
- Open the variables page
- Open the states page
- Copy the workspace URL
- Copy the workspace name
- Refresh the workspace cache

### Refresh Workspace Cache

Background command that refreshes the cached workspace list. It is configured with a daily interval and can also be run manually from Raycast.
