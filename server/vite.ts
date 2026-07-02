import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { type Server } from "http";
import { nanoid } from "nanoid";

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

const KNOWN_SPA_ROUTES: RegExp[] = [
  /^\/portal(\/.*)?$/,
  /^\/auth$/,
  /^\/sms-opt-in$/,
  /^\/accept-invite\/[^/]+$/,
  /^\/track\/[^/]+$/,
  /^\/dashboard(\/.*)?$/,
  /^\/important$/,
  /^\/admin$/,
  /^\/office-setup$/,
];

function isKnownSpaRoute(pathname: string): boolean {
  return KNOWN_SPA_ROUTES.some((pattern) => pattern.test(pathname));
}

const BASE_URL = "https://portal.ottojobtracker.com";
const DEFAULT_OG_IMAGE = `${BASE_URL}/og-image.png`;

interface RouteMeta {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  jsonLd?: object[];
}

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Do I need IT or a server to set this up?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No, but Otto works fine if you have either. Out of the box, Otto installs like any desktop app and runs on a regular office computer — no server, no IT call. If you do have IT, they can deploy or back it up however they prefer.",
      },
    },
    {
      "@type": "Question",
      name: "Does Otto work for multi-location practices?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes — as long as each location runs its optical independently. Each location installs its own Host and manages its own jobs. Otto isn't designed for shared queues across locations.",
      },
    },
    {
      "@type": "Question",
      name: "What happens if the Host computer is turned off?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Clients pause until the Host is back. Otto is built around one source of truth so two staff can't accidentally save conflicting changes — by design. We recommend leaving the Host machine on during business hours.",
      },
    },
    {
      "@type": "Question",
      name: "Can I import our existing orders from Excel?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Otto supports CSV import during setup or any time after.",
      },
    },
    {
      "@type": "Question",
      name: "What data does Otto send to your servers?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No patient information, ever. PHI lives entirely on your office computer. Otto sends a daily license check and anonymous product usage signals so we know which features get used and where to invest. Nothing personal, nothing about your patients, nothing about your orders.",
      },
    },
    {
      "@type": "Question",
      name: "Can I use Otto from home?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Otto runs on your office's local network. Remote viewing is possible if your IT sets up a VPN, but Otto itself is in-office by design.",
      },
    },
    {
      "@type": "Question",
      name: "What happens after the 7-day trial?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Pick a plan or stop. No credit card on file means no surprise charge.",
      },
    },
  ],
};

const SOFTWARE_APP_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Otto Job Tracker",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Windows, macOS",
  description:
    "Shared worklist software for private optometry practices. Track optical orders, lab jobs, and patient pickups in real time across your team.",
  offers: {
    "@type": "Offer",
    price: "40",
    priceCurrency: "USD",
  },
  audience: {
    "@type": "BusinessAudience",
    audienceType: "Optometry Practices, Optical Labs",
  },
  url: `${BASE_URL}/portal`,
};

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === "/portal" || pathname === "/portal/") {
    return {
      title: "Otto — Optical Order Tracking Software for Optometry Practices",
      description:
        "Otto is shared worklist software for private optometry practices. Track optical orders, lab jobs, and patient pickups in real time across your team. 7-day free trial, no credit card.",
      canonical: `${BASE_URL}/portal`,
      robots: "index, follow",
      ogTitle: "Otto — Optical Order Tracking for Optometry Practices",
      ogDescription:
        "Shared worklist software for private optometry practices. Real-time order tracking. 7-day free trial.",
      ogImage: DEFAULT_OG_IMAGE,
      jsonLd: [SOFTWARE_APP_JSON_LD, FAQ_JSON_LD],
    };
  }

  if (pathname === "/portal/demo") {
    return {
      title: "Interactive Demo — Otto Job Tracker",
      description:
        "Try Otto in your browser before you install. Explore the shared worklist, overdue alerts, and job notes in a live simulation — no download required.",
      canonical: `${BASE_URL}/portal/demo`,
      robots: "index, follow",
      ogTitle: "Try Otto — Interactive Optical Order Tracking Demo",
      ogDescription:
        "See how Otto works before committing. Live browser demo of the shared worklist for optometry practices.",
      ogImage: DEFAULT_OG_IMAGE,
      jsonLd: [SOFTWARE_APP_JSON_LD],
    };
  }

  if (pathname === "/portal/get-desktop") {
    return {
      title: "Download Otto Desktop — Windows & Mac Installer",
      description:
        "Download the Otto desktop app for Windows or macOS. Install the Host on your main computer and connect Client workstations across your practice.",
      canonical: `${BASE_URL}/portal/get-desktop`,
      robots: "index, follow",
      ogTitle: "Download Otto Desktop — Windows & Mac",
      ogDescription:
        "Get the Otto installer for your practice. Runs on Windows and macOS with no server required.",
      ogImage: DEFAULT_OG_IMAGE,
      jsonLd: [SOFTWARE_APP_JSON_LD],
    };
  }

  if (pathname === "/portal/get-desktop/install-setup") {
    return {
      title: "Install & Set Up Otto Desktop — Step-by-Step Guide",
      description:
        "Complete setup guide for Otto Desktop. Configure your Host machine, connect Client workstations, and migrate existing data — with checklists for every step.",
      canonical: `${BASE_URL}/portal/get-desktop/install-setup`,
      robots: "index, follow",
      ogTitle: "Otto Desktop Install & Setup Guide",
      ogDescription:
        "Step-by-step checklist for setting up Otto on your practice's Host and Client computers.",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  if (pathname === "/portal/get-desktop/update-recover") {
    return {
      title: "Update, Replace Host & Recover Data — Otto Desktop Guide",
      description:
        "How to update Otto, move the Host to a new computer, and restore data from backups. Playbook for hardware replacement and disaster recovery.",
      canonical: `${BASE_URL}/portal/get-desktop/update-recover`,
      robots: "index, follow",
      ogTitle: "Otto Desktop: Update, Replace Host & Recover Data",
      ogDescription:
        "Replace your Host machine or recover from a backup. Step-by-step playbook for Otto Desktop maintenance.",
      ogImage: DEFAULT_OG_IMAGE,
    };
  }

  if (pathname === "/portal/login") {
    return {
      title: "Sign In — Otto Job Tracker",
      description: "Sign in to your Otto practice account.",
      canonical: `${BASE_URL}/portal/login`,
      robots: "noindex, nofollow",
    };
  }

  if (pathname === "/portal/signup") {
    return {
      title: "Start Free Trial — Otto Job Tracker",
      description: "Create your Otto account and start a 7-day free trial.",
      canonical: `${BASE_URL}/portal/signup`,
      robots: "noindex, nofollow",
    };
  }

  if (pathname === "/portal/verify-email") {
    return {
      title: "Verify Your Email — Otto Job Tracker",
      description: "Confirm your email address to activate your Otto account.",
      canonical: `${BASE_URL}/portal/verify-email`,
      robots: "noindex, nofollow",
    };
  }

  if (pathname.startsWith("/track/")) {
    return {
      title: "Order Status — Otto",
      description: "Check the current status of your optical order.",
      canonical: `${BASE_URL}${pathname}`,
      robots: "noindex, nofollow",
    };
  }

  return {
    title: "Otto — Optical Order Tracking Software for Optometry Practices",
    description:
      "Otto is shared worklist software for private optometry practices. Track optical orders, lab jobs, and patient pickups in real time.",
    canonical: `${BASE_URL}${pathname}`,
    robots: "noindex, nofollow",
  };
}

function buildMetaHtml(meta: RouteMeta): string {
  const og = meta.ogTitle
    ? `
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escAttr(meta.ogTitle)}" />
    <meta property="og:description" content="${escAttr(meta.ogDescription ?? meta.description)}" />
    <meta property="og:image" content="${escAttr(meta.ogImage ?? DEFAULT_OG_IMAGE)}" />
    <meta property="og:url" content="${escAttr(meta.canonical)}" />
    <meta property="og:site_name" content="Otto" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escAttr(meta.ogTitle)}" />
    <meta name="twitter:description" content="${escAttr(meta.ogDescription ?? meta.description)}" />
    <meta name="twitter:image" content="${escAttr(meta.ogImage ?? DEFAULT_OG_IMAGE)}" />`
    : "";

  const jsonLdBlocks = (meta.jsonLd ?? [])
    .map(
      (schema) =>
        `\n    <script type="application/ld+json">\n    ${JSON.stringify(schema, null, 2).replace(/\n/g, "\n    ")}\n    </script>`
    )
    .join("");

  return `<title>${escHtml(meta.title)}</title>
    <meta name="description" content="${escAttr(meta.description)}" />
    <link rel="canonical" href="${escAttr(meta.canonical)}" />
    <meta name="robots" content="${escAttr(meta.robots)}" />${og}${jsonLdBlocks}`;
}

function escAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function injectMeta(template: string, pathname: string): string {
  const meta = getRouteMeta(pathname);
  const metaHtml = buildMetaHtml(meta);
  return template.replace("<!-- ROUTE_META_PLACEHOLDER -->", metaHtml);
}

export async function setupVite(app: Express, server: Server) {
  // Dev-only. vite and the vite config are devDependencies that get pruned out
  // of the production image, so they must never be statically imported from this
  // module: esbuild keeps bare imports external-but-static, and ESM resolves the
  // whole static import graph at process start — a top-level `import "vite"`
  // crashes the production container with ERR_MODULE_NOT_FOUND before the
  // NODE_ENV guard in index.ts can run. Load vite lazily and let it read its own
  // config file instead of importing ../vite.config into the bundle.
  const { createServer: createViteServer, createLogger } = await import("vite");
  const viteLogger = createLogger();

  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    configFile: path.resolve(import.meta.dirname, "..", "vite.config.ts"),
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    const pathname = url.split("?")[0];

    if (!isKnownSpaRoute(pathname)) {
      res.status(404).set({ "Content-Type": "text/html" }).end("<!DOCTYPE html><html><body><h1>404 Not Found</h1></body></html>");
      return;
    }

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      template = injectMeta(template, pathname);
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(import.meta.dirname, "public");

  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(express.static(distPath));

  // fall through to index.html only for known SPA routes; return 404 for everything else
  app.use("*", (req, res) => {
    const pathname = req.originalUrl.split("?")[0];
    if (!isKnownSpaRoute(pathname)) {
      res.status(404).sendFile(path.resolve(distPath, "index.html"));
      return;
    }
    const indexPath = path.resolve(distPath, "index.html");
    fs.readFile(indexPath, "utf-8", (err, template) => {
      if (err) {
        res.status(500).end("Server error");
        return;
      }
      const page = injectMeta(template, pathname);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    });
  });
}
