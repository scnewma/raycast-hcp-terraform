export interface RawPreferences {
  remotesConfig: string;
  remoteTokens: string;
}

interface RemoteConfigInput {
  id?: unknown;
  label?: unknown;
  baseUrl?: unknown;
  orgs?: unknown;
}

interface ParsedRemoteConfig {
  id: string;
  label: string;
  baseUrl: string;
  orgs: string[];
}

export interface RemoteConfig {
  id: string;
  label: string;
  baseUrl: string;
  apiBaseUrl: string;
  host: string;
  orgs: string[];
  token: string;
  remoteType: "tfc" | "tfe";
}

export interface ParsedPreferences {
  remotes: RemoteConfig[];
  parseError: string | null;
}

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function deriveApiBaseUrl(baseUrl: string): string {
  return `${normalizeBaseUrl(baseUrl)}/api/v2`;
}

function parseOrgList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function parseRemoteConfigs(raw: string): ParsedRemoteConfig[] {
  if (!raw.trim()) return [];

  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("remotesConfig must be a JSON array");
  }

  return parsed.map((entry, index) => {
    const remote = entry as RemoteConfigInput;
    const id = typeof remote.id === "string" ? remote.id.trim() : "";
    const label = typeof remote.label === "string" ? remote.label.trim() : "";
    const baseUrl = typeof remote.baseUrl === "string" ? normalizeBaseUrl(remote.baseUrl) : "";
    const orgs = parseOrgList(remote.orgs);

    if (!id) throw new Error(`Remote at index ${index} is missing id`);
    if (!label) throw new Error(`Remote '${id}' is missing label`);
    if (!baseUrl) throw new Error(`Remote '${id}' is missing baseUrl`);

    try {
      new URL(baseUrl);
    } catch {
      throw new Error(`Remote '${id}' has an invalid baseUrl`);
    }

    return { id, label, baseUrl, orgs };
  });
}

function parseTokenMap(raw: string): Record<string, string> {
  if (!raw.trim()) return {};

  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("remoteTokens must be a JSON object keyed by remote id");
  }

  return Object.fromEntries(
    Object.entries(parsed)
      .filter((entry): entry is [string, string] => typeof entry[0] === "string" && typeof entry[1] === "string")
      .map(([key, value]) => [key.trim(), value.trim()]),
  );
}

export function parsePreferences(raw: RawPreferences): ParsedPreferences {
  try {
    const remoteConfigs = parseRemoteConfigs(raw.remotesConfig);
    const tokenMap = parseTokenMap(raw.remoteTokens);

    const remotes = remoteConfigs.map((remote) => {
      const token = tokenMap[remote.id] || "";
      const host = new URL(remote.baseUrl).host;

      return {
        id: remote.id,
        label: remote.label,
        baseUrl: remote.baseUrl,
        apiBaseUrl: deriveApiBaseUrl(remote.baseUrl),
        host,
        orgs: remote.orgs,
        token,
        remoteType: host === "app.terraform.io" ? "tfc" : "tfe",
      } satisfies RemoteConfig;
    });

    return {
      remotes,
      parseError: null,
    };
  } catch (error) {
    return {
      remotes: [],
      parseError: error instanceof Error ? error.message : String(error),
    };
  }
}

export function validatePreferences(prefs: ParsedPreferences): string | null {
  if (prefs.parseError) {
    return prefs.parseError;
  }

  if (prefs.remotes.length === 0) {
    return "At least one remote must be configured";
  }

  const seenIds = new Set<string>();
  for (const remote of prefs.remotes) {
    if (seenIds.has(remote.id)) {
      return `Remote id '${remote.id}' is duplicated`;
    }
    seenIds.add(remote.id);

    if (remote.orgs.length === 0) {
      return `Remote '${remote.id}' must include at least one organization`;
    }

    if (!remote.token) {
      return `Remote '${remote.id}' is missing a token in remoteTokens`;
    }
  }

  return null;
}
