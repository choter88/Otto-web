// Mirrors: N/A — demo-only component
import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowRight, X } from "lucide-react";
import BookDemoButton from "./demo-book-demo-button";

export default function DemoBanner() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="bg-[var(--otto-indigo-soft)] dark:bg-indigo-950/40 border-b border-otto-hairline px-4 py-2.5 shrink-0">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-otto-ink dark:text-indigo-100">
          <span className="font-semibold">Interactive Demo</span>
          <span className="hidden sm:inline text-otto-ink-muted dark:text-indigo-200"> — explore Otto with sample data. Changes stay in your browser.</span>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <BookDemoButton size="sm" className="h-7 text-xs px-3" />
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3"
            asChild
          >
            <Link href="/signup">
              Start Free Trial
              <ArrowRight className="h-3 w-3 ml-1" />
            </Link>
          </Button>
          <button
            onClick={() => setDismissed(true)}
            className="text-otto-ink-muted hover:text-otto-ink dark:hover:text-indigo-200 p-1"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
