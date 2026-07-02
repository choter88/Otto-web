import { Button } from "@/components/ui/button";
import { CalendarClock } from "lucide-react";

// ponytail: single booking constant — the founder's live-demo scheduling link.
export const BOOK_DEMO_URL = "https://calendly.com/peter-hyung-cho/30min";

interface Props {
  label?: string;
  size?: "sm" | "default" | "lg";
  variant?: "default" | "outline" | "ghost";
  className?: string;
}

export default function BookDemoButton({
  label = "Book a live demo",
  size = "default",
  variant = "default",
  className,
}: Props) {
  return (
    <Button asChild size={size} variant={variant} className={className}>
      <a href={BOOK_DEMO_URL} target="_blank" rel="noopener noreferrer">
        <CalendarClock className="mr-2 h-4 w-4" />
        {label}
      </a>
    </Button>
  );
}
