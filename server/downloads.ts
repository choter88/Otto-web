import type { Express, Request, Response } from "express";
import { Readable } from "node:stream";

const OTTO_DESKTOP_ALLOWED_FILES = new Map<
  string,
  { contentType: string; contentDispositionFilename: string }
>([
  [
    "otto-tracker-mac-arm64.dmg",
    {
      contentType: "application/x-apple-diskimage",
      contentDispositionFilename: "otto-tracker-mac-arm64.dmg",
    },
  ],
  [
    "otto-tracker-mac-x64.dmg",
    {
      contentType: "application/x-apple-diskimage",
      contentDispositionFilename: "otto-tracker-mac-x64.dmg",
    },
  ],
  [
    "otto-tracker-win-x64.exe",
    {
      contentType: "application/vnd.microsoft.portable-executable",
      contentDispositionFilename: "otto-tracker-win-x64.exe",
    },
  ],
]);

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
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
          ...(range ? { range } : {}),
        },
        redirect: "follow",
      });

      // If upstream responds with an error, avoid reflecting any upstream HTML/error pages.
      if (!upstreamRes.ok) {
        return res.status(502).send("Failed to fetch installer");
      }

      res.status(upstreamRes.status);
      res.setHeader("Content-Type", fileMeta.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileMeta.contentDispositionFilename}"`,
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

