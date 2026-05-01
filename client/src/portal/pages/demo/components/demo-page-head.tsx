// Mirrors: otto-job-tracker/client/src/components/page-head.tsx
import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeadProps {
  title?: string;
  sub?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export default function DemoPageHead({ title, sub, actions, className }: PageHeadProps) {
  if (!title && !sub && !actions) return null;
  return (
    <div className={cn("flex items-end justify-between gap-4 mb-5 flex-wrap", className)}>
      <div className="min-w-0">
        {title ? (
          <h1 className="font-display text-[30px] font-medium leading-[1.05] tracking-[-0.03em] text-otto-ink dark:text-gray-100 m-0">
            {title}
          </h1>
        ) : null}
        {sub ? (
          <div className={cn(
            "text-otto-ink-muted text-[13px] tabular-nums flex items-center gap-2 flex-wrap tracking-[-0.005em]",
            title && "mt-2",
          )}>
            {sub}
          </div>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SubDot() {
  return <span className="text-gray-400 dark:text-gray-600">·</span>;
}

export function SubAccent({ children }: { children: ReactNode }) {
  return <span className="text-otto-indigo-strong font-medium">{children}</span>;
}

export function SubDanger({ children }: { children: ReactNode }) {
  return <span className="text-red-600 dark:text-red-400 font-medium">{children}</span>;
}

export function SubSuccess({ children }: { children: ReactNode }) {
  return <span className="text-otto-emerald font-medium">{children}</span>;
}
