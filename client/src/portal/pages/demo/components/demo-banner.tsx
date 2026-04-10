// Mirrors: N/A — demo-only component
import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowRight, X } from "lucide-react";

export default function DemoBanner() {
  const [, setLocation] = useLocation();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="bg-indigo-50 dark:bg-indigo-950 border-b border-indigo-200 dark:border-indigo-800 px-4 py-2.5 shrink-0">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-indigo-800 dark:text-indigo-200">
          <span className="font-semibold">Interactive Demo</span>
          <span className="hidden sm:inline"> — explore Otto with sample data. Changes stay in your browser.</span>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            className="bg-indigo-600 hover:bg-indigo-700 text-white h-7 text-xs px-3"
            onClick={() => setLocation("/signup")}
          >
            Start Free Trial
            <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
          <button
            onClick={() => setDismissed(true)}
            className="text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-200 p-1"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
