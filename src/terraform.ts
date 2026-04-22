import type { CachedWorkspace } from "./cache";
import type { RemoteConfig } from "./preferences";

interface JsonApiLinkObject {
  href?: string;
}

interface JsonApiResource {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
  links?: Record<string, string>;
  relationships?: {
    project?: {
      data?: {
        id?: string;
      } | null;
    };
  };
}

interface JsonApiResponse {
  data: JsonApiResource[];
  included?: JsonApiResource[];
  links?: {
    next?: string | JsonApiLinkObject | null;
  };
}

function getNextLink(response: JsonApiResponse, apiBaseUrl: string): string | null {
  const next = response.links?.next;
  if (!next) return null;

  const href = typeof next === "string" ? next : next.href;
  if (!href) return null;

  return new URL(href, apiBaseUrl).toString();
}

function getString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function buildWorkspaceUrl(baseUrl: string, organization: string, name: string, selfHtml: string | null): string {
  if (selfHtml) {
    return new URL(selfHtml, baseUrl).toString();
  }

  return `${baseUrl}/app/${encodeURIComponent(organization)}/workspaces/${encodeURIComponent(name)}`;
}

async function fetchJson<T>(url: string, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
    },
  });

  if (!response.ok) {
    throw new Error(`Terraform API error (${response.status}) for ${url}`);
  }

  return response.json() as Promise<T>;
}

export async function fetchOrgWorkspaces(remote: RemoteConfig, organization: string): Promise<CachedWorkspace[]> {
  const firstUrl = `${remote.apiBaseUrl}/organizations/${encodeURIComponent(organization)}/workspaces?page[size]=100&include=project`;
  const allResources: JsonApiResource[] = [];
  const projects = new Map<string, string>();
  let nextUrl: string | null = firstUrl;

  while (nextUrl) {
    const response = await fetchJson<JsonApiResponse>(nextUrl, remote.token);
    allResources.push(...response.data);

    for (const resource of response.included || []) {
      if (resource.type !== "projects") continue;
      const name = getString(resource.attributes?.name);
      if (name) {
        projects.set(resource.id, name);
      }
    }

    nextUrl = getNextLink(response, remote.apiBaseUrl);
  }

  return allResources.map((resource) => {
    const attributes = resource.attributes || {};
    const name = getString(attributes.name) || resource.id;
    const projectId = resource.relationships?.project?.data?.id;

    return {
      id: `${remote.id}:${resource.id}`,
      workspaceId: resource.id,
      name,
      organization,
      projectName: projectId ? projects.get(projectId) || null : null,
      remoteId: remote.id,
      remoteLabel: remote.label,
      remoteHost: remote.host,
      remoteType: remote.remoteType,
      workspaceUrl: buildWorkspaceUrl(remote.baseUrl, organization, name, getString(resource.links?.["self-html"])),
      terraformVersion: getString(attributes["terraform-version"]),
      executionMode: getString(attributes["execution-mode"]),
      description: getString(attributes.description),
      updatedAt: getString(attributes["updated-at"]),
    } satisfies CachedWorkspace;
  });
}

export async function fetchAllWorkspaces(remotes: RemoteConfig[]): Promise<CachedWorkspace[]> {
  const results = await Promise.all(
    remotes.flatMap((remote) => remote.orgs.map((organization) => fetchOrgWorkspaces(remote, organization))),
  );

  return results.flat().sort((a, b) => a.name.localeCompare(b.name));
}
