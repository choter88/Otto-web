import type { Express, Request, Response } from "express";
import { Readable } from "node:stream";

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

/**
 * Extract the GitHub repo path (owner/repo) from a releases/latest/download URL.
 * e.g. "https://github.com/choter88/otto-job-tracker/releases/latest/download"
 * → "choter88/otto-job-tracker"
 */
function extractGithubRepo(baseUrl: string): string | null {
  const match = baseUrl.match(
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/latest\/download\/?$/,
  );
  return match ? match[1] : null;
}

// Cache the latest release API response for 1 hour
const VERSION_CACHE_TTL_MS = 60 * 60 * 1000;
interface ReleaseCache {
  tagName: string;
  assets: Array<{ name: string; url: string }>;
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
      assets: Array<{ name: string; url: string }>;
    };

    releaseCache = {
      tagName: data.tag_name,
      assets: data.assets.map((a) => ({ name: a.name, url: a.url })),
      fetchedAt: Date.now(),
    };
    return releaseCache;
  } catch {
    return releaseCache ?? null;
  }
}

function versionedFilename(base: string, version: string): string {
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx === -1) return `${base}-${version}`;
  return `${base.slice(0, dotIdx)}-${version}${base.slice(dotIdx)}`;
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

    try {
      let assetApiUrl: string;

      if (repo) {
        // Private repo: use GitHub API to resolve the asset URL
        const release = await fetchLatestRelease(repo);
        if (!release) {
          return res.status(502).send("Failed to fetch installer");
        }

        const asset = release.assets.find((a) => a.name === filename);
        if (!asset) {
          return res.status(404).send("Not found");
        }

        // Stream the asset via the API endpoint with Accept: application/octet-stream
        const range = req.headers.range;
        const upstreamRes = await fetch(asset.url, {
          headers: {
            ...githubAuthHeaders(),
            Accept: "application/octet-stream",
            ...(range ? { range } : {}),
          },
          redirect: "follow",
        });

        if (!upstreamRes.ok) {
          return res.status(502).send("Failed to fetch installer");
        }

        const downloadFilename = versionedFilename(fileMeta.baseFilename, release.tagName);

        res.status(upstreamRes.status);
        res.setHeader("Content-Type", fileMeta.contentType);
        res.setHeader("Content-Disposition", `attachment; filename="${downloadFilename}"`);
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader("X-Content-Type-Options", "nosniff");

        const contentLength = upstreamRes.headers.get("content-length");
        if (contentLength) res.setHeader("Content-Length", contentLength);

        const acceptRanges = upstreamRes.headers.get("accept-ranges");
        if (acceptRanges) res.setHeader("Accept-Ranges", acceptRanges);

        const contentRange = upstreamRes.headers.get("content-range");
        if (contentRange) res.setHeader("Content-Range", contentRange);

        const body = upstreamRes.body;
        if (!body) return res.end();

        Readable.fromWeb(body as any).pipe(res);
      } else {
        // Non-GitHub or public URL: fetch directly
        const upstreamUrl = `${baseUrl.replace(/\/+$/, "")}/${filename}`;
        const range = req.headers.range;
        const upstreamRes = await fetch(upstreamUrl, {
          headers: {
            ...githubAuthHeaders(),
            ...(range ? { range } : {}),
          },
          redirect: "follow",
        });

        if (!upstreamRes.ok) {
          return res.status(502).send("Failed to fetch installer");
        }

        res.status(upstreamRes.status);
        res.setHeader("Content-Type", fileMeta.contentType);
        res.setHeader("Content-Disposition", `attachment; filename="${fileMeta.baseFilename}"`);
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader("X-Content-Type-Options", "nosniff");

        const contentLength = upstreamRes.headers.get("content-length");
        if (contentLength) res.setHeader("Content-Length", contentLength);

        const body = upstreamRes.body;
        if (!body) return res.end();

        Readable.fromWeb(body as any).pipe(res);
      }
    } catch {
      res.status(502).send("Failed to fetch installer");
    }
  });
}
