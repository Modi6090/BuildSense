export class GitHubRepositoryError extends Error {
  readonly status: number;
  readonly retryAfter?: number;

  constructor(status: number, message: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function githubRepositoryId(value: unknown): bigint | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value)) value = String(value);
  if (typeof value !== "string" || !/^[1-9][0-9]{0,18}$/.test(value)) return;
  const id = BigInt(value);
  if (id <= 9223372036854775807n) return id;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}

function parseRepository(value: unknown) {
  const repository = object(value);
  const id = githubRepositoryId(repository.id);
  const owner = object(repository.owner).login;
  const { name, html_url: url, private: isPrivate, visibility, default_branch: defaultBranch } = repository;
  if (!id || typeof owner !== "string" || !owner || typeof name !== "string" || !name ||
      typeof url !== "string" || typeof isPrivate !== "boolean" || typeof defaultBranch !== "string" ||
      (visibility !== undefined && visibility !== "public" && visibility !== "private" && visibility !== "internal")) {
    throw new Error();
  }
  const parsedUrl = new URL(url);
  if (parsedUrl.origin !== "https://github.com" || parsedUrl.username || parsedUrl.password ||
      parsedUrl.search || parsedUrl.hash) throw new Error();
  return { id: id.toString(), owner, name, url, visibility: visibility ?? (isPrivate ? "private" : "public"),
    defaultBranch, isPrivate };
}

type GitHubRepository = ReturnType<typeof parseRepository>;
const repositoriesUrl = "https://api.github.com/user/repos";

async function checkStatus(response: Response) {
  if (response.ok) return;
  if (response.status === 401) throw new GitHubRepositoryError(401, "Reconnect the GitHub account");
  if (response.status === 404) throw new GitHubRepositoryError(404, "GitHub repository access not found");

  if (response.status === 403 || response.status === 429) {
    const retry = response.headers.get("retry-after");
    const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
    const body: unknown = response.status === 403 && !retry && !exhausted
      ? await response.json().catch(() => null) : null;
    const message = body && typeof body === "object" && "message" in body ? body.message : undefined;
    if (response.status === 429 || retry || exhausted ||
        (typeof message === "string" && /rate limit exceeded|secondary rate limit|abuse detection/i.test(message))) {
      const reset = response.headers.get("x-ratelimit-reset");
      const wait = retry && /^\d{1,10}$/.test(retry) ? Number(retry)
        : exhausted && reset && /^\d{1,10}$/.test(reset) ? Number(reset) - Math.floor(Date.now() / 1000)
        : 60;
      throw new GitHubRepositoryError(429, "GitHub rate limit reached", Math.max(1, wait));
    }
    throw new GitHubRepositoryError(403, "GitHub denied repository access");
  }
  throw new GitHubRepositoryError(502, "GitHub repository request failed");
}

export async function listGitHubRepositories(
  fetcher: typeof fetch, token: string, page: number, perPage: number, signal: AbortSignal,
): Promise<{ repositories: GitHubRepository[]; nextPage: number | null }> {
  try {
    const url = new URL(repositoriesUrl);
    url.search = new URLSearchParams({
      affiliation: "owner,collaborator,organization_member",
      sort: "full_name",
      page: String(page),
      per_page: String(perPage),
    }).toString();
    const response = await fetcher(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "DevOpsAI",
      },
      redirect: "error",
      signal,
    });
    await checkStatus(response);
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error();
    const next = response.headers.get("link")?.match(/<([^>]+)>\s*;\s*rel="next"/)?.[1];
    if (next) {
      const link = new URL(next);
      if (link.origin + link.pathname !== repositoriesUrl || link.searchParams.get("page") !== String(page + 1)) {
        throw new Error();
      }
    }
    return { repositories: data.map(parseRepository), nextPage: next ? page + 1 : null };
  } catch (error) {
    if (error instanceof GitHubRepositoryError) throw error;
    throw new GitHubRepositoryError(502, "GitHub repository request failed");
  }
}
