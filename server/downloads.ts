import type { Express, Request, Response } from "express";

const OTTO_DESKTOP_ALLOWED_FILES = new Map<
  string,
  { contentType: string; baseFilename: string }
>([
  [
    "otto-tracker-mac-arm64.dmg",
    {
      contentType: "application/x-apple-diskimage",
      baseFilename: "otto-tracker-mac-arm64.dmg",
    },
  ],
  [
    "otto-tracker-mac-x64.dmg",
    {
      contentType: "application/x-apple-diskimage",
      baseFilename: "otto-tracker-mac-x64.dmg",
    },
  ],
  [
    "otto-tracker-win-x64.exe",
    {
      contentType: "application/vnd.microsoft.portable-executable",
      baseFilename: "otto-tracker-win-x64.exe",
    },
  ],
]);

function githubAuthHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return {};
  return { Authorization: `token ${token}` };
}

function extractGithubRepo(baseUrl: string): string | null {
  const match = baseUrl.match(
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/latest\/download\/?$/,
  );
  return match ? match[1] : null;
}

// Cache the latest release info for 1 hour
const VERSION_CACHE_TTL_MS = 60 * 60 * 1000;
interface ReleaseCache {
  tagName: string;
  assets: Array<{ name: string; id: number }>;
  fetchedAt: number;
}
let releaseCache: ReleaseCache | null = null;

async function fetchLatestRelease(repo: string): Promise<ReleaseCache | null> {
  if (releaseCache && Date.now() - releaseCache.fetchedAt < VERSION_CACHE_TTL_MS) {
    return releaseCache;
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          ...githubAuthHeaders(),
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
      },
    );
    if (!res.ok) return null;

    const data = await res.json() as {
      tag_name: string;
      assets: Array<{ name: string; id: number }>;
    };

    releaseCache = {
      tagName: data.tag_name,
      assets: data.assets.map((a) => ({ name: a.name, id: a.id })),
      fetchedAt: Date.now(),
    };
    return releaseCache;
  } catch {
    return releaseCache ?? null;
  }
}

/**
 * Get the pre-signed download URL for a GitHub release asset.
 * GitHub API returns a 302 to a pre-signed CDN URL — capture the Location header
 * and redirect the browser there directly instead of proxying the bytes.
 */
async function resolveAssetDownloadUrl(repo: string, assetId: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases/assets/${assetId}`,
      {
        headers: {
          ...githubAuthHeaders(),
          Accept: "application/octet-stream",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        redirect: "manual",
      },
    );

    if (res.status === 302) {
      return res.headers.get("location");
    }

    // Some environments follow the redirect — in that case fall back to the URL
    if (res.ok) {
      return res.url;
    }

    return null;
  } catch {
    return null;
  }
}

export function mountDownloadRoutes(app: Express) {
  app.get("/downloads/otto/:filename", async (req: Request, res: Response) => {
    const filename = req.params.filename;
    const fileMeta = OTTO_DESKTOP_ALLOWED_FILES.get(filename);
    if (!fileMeta) {
      return res.status(404).send("Not found");
    }

    const baseUrl = process.env.OTTO_DESKTOP_DOWNLOADS_BASE_URL;
    if (!baseUrl) {
      return res.status(503).send("Otto Desktop downloads are not configured");
    }

    const repo = extractGithubRepo(baseUrl);
    if (!repo) {
      return res.status(503).send("Otto Desktop downloads are not configured");
    }

    try {
      const release = await fetchLatestRelease(repo);
      if (!release) {
        return res.status(502).send("Failed to fetch installer info");
      }

      const asset = release.assets.find((a) => a.name === filename);
      if (!asset) {
        return res.status(404).send("Installer not found");
      }

      const downloadUrl = await resolveAssetDownloadUrl(repo, asset.id);
      if (!downloadUrl) {
        return res.status(502).send("Failed to resolve installer URL");
      }

      // Redirect the browser directly to the pre-signed CDN URL.
      // No auth needed — the URL itself is the credential.
      return res.redirect(302, downloadUrl);
    } catch {
      return res.status(502).send("Failed to fetch installer");
    }
  });
}
