import { Sparkles } from "lucide-react";
import { DEMO_CLIPS, type DemoClipKey } from "../demo-config";
import BookDemoButton from "./demo-book-demo-button";

interface Props {
  title: string;
  pitch: string;
  clipKey?: DemoClipKey;
  bullets?: string[];
}

export default function DemoFeatureTeaser({ title, pitch, clipKey, bullets }: Props) {
  const clip = clipKey ? DEMO_CLIPS[clipKey] : null;

  return (
    <div className="mx-auto max-w-2xl py-8">
      <div className="rounded-2xl border border-otto-hairline bg-white dark:bg-gray-900 p-8 shadow-otto-sm">
        <div className="flex items-center gap-2 text-otto-indigo mb-3">
          <Sparkles className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-[0.15em]">In the full app</span>
        </div>
        <h2 className="font-display text-2xl font-semibold text-otto-ink dark:text-gray-100 mb-2">
          {title}
        </h2>
        <p className="text-otto-ink-muted leading-relaxed mb-5">{pitch}</p>

        {clip ? (
          <video
            src={clip}
            controls
            playsInline
            className="w-full rounded-xl border border-otto-hairline mb-5 bg-black"
          />
        ) : (
          <div className="mb-5 aspect-video w-full rounded-xl border border-dashed border-otto-hairline bg-otto-paper grid place-items-center text-otto-ink-muted text-sm px-6 text-center">
            See this in a 15-minute live walkthrough.
          </div>
        )}

        {bullets && bullets.length > 0 && (
          <ul className="mb-6 space-y-1.5 text-sm text-otto-ink-muted">
            {bullets.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 rounded-full bg-otto-indigo shrink-0" />
                {b}
              </li>
            ))}
          </ul>
        )}

        <BookDemoButton label="See it live — book a demo" />
      </div>
    </div>
  );
}
