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

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** Build auth headers for GitHub API/release requests (private repos). */
function githubAuthHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return {};
  return { Authorization: `token ${token}`, Accept: "application/octet-stream" };
}

/**
 * Insert a version tag before the file extension.
 * e.g. ("otto-tracker-mac-arm64.dmg", "v1.2.0") → "otto-tracker-mac-arm64-v1.2.0.dmg"
 */
function versionedFilename(base: string, version: string): string {
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx === -1) return `${base}-${version}`;
  return `${base.slice(0, dotIdx)}-${version}${base.slice(dotIdx)}`;
}

// ---------------------------------------------------------------------------
// Resolve the latest release version from GitHub by following the
// /releases/latest redirect (e.g. → /releases/tag/v1.0.0).
// Result is cached in-memory for 1 hour to avoid hitting GitHub on every download.
// ---------------------------------------------------------------------------
const VERSION_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let cachedVersion: { version: string; fetchedAt: number } | null = null;

async function resolveLatestVersion(baseUrl: string): Promise<string | null> {
  // Only resolve for GitHub /releases/latest/download URLs
  const match = baseUrl.match(
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/latest\/download\/?$/,
  );
  if (!match) return null;

  if (cachedVersion && Date.now() - cachedVersion.fetchedAt < VERSION_CACHE_TTL_MS) {
    return cachedVersion.version;
  }

  const repo = match[1];
  const latestUrl = `https://github.com/${repo}/releases/latest`;

  try {
    // HEAD with redirect: "manual" to read the Location header without downloading
    const headRes = await fetch(latestUrl, {
      method: "HEAD",
      redirect: "manual",
      headers: githubAuthHeaders(),
    });
    const location = headRes.headers.get("location"); // e.g. https://github.com/…/releases/tag/v1.0.0
    if (!location) return null;

    const tagMatch = location.match(/\/releases\/tag\/(.+)$/);
    if (!tagMatch) return null;

    const version = decodeURIComponent(tagMatch[1]);
    cachedVersion = { version, fetchedAt: Date.now() };
    return version;
  } catch {
    return cachedVersion?.version ?? null; // fall back to stale cache on error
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

    const upstreamUrl = joinUrl(baseUrl, filename);

    try {
      const range = req.headers.range;
      const upstreamRes = await fetch(upstreamUrl, {
        headers: {
          ...githubAuthHeaders(),
          ...(range ? { range } : {}),
        },
        redirect: "follow",
      });

      // If upstream responds with an error, avoid reflecting any upstream HTML/error pages.
      if (!upstreamRes.ok) {
        return res.status(502).send("Failed to fetch installer");
      }

      // Resolve version for the download filename (best-effort, non-blocking on failure)
      const version = await resolveLatestVersion(baseUrl);
      const downloadFilename = version
        ? versionedFilename(fileMeta.baseFilename, version)
        : fileMeta.baseFilename;

      res.status(upstreamRes.status);
      res.setHeader("Content-Type", fileMeta.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${downloadFilename}"`,
      );
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");

      const contentLength = upstreamRes.headers.get("content-length");
      if (contentLength) res.setHeader("Content-Length", contentLength);

      const acceptRanges = upstreamRes.headers.get("accept-ranges");
      if (acceptRanges) res.setHeader("Accept-Ranges", acceptRanges);

      const contentRange = upstreamRes.headers.get("content-range");
      if (contentRange) res.setHeader("Content-Range", contentRange);

      const body = upstreamRes.body;
      if (!body) {
        return res.end();
      }

      Readable.fromWeb(body as any).pipe(res);
    } catch {
      res.status(502).send("Failed to fetch installer");
    }
  });
}

