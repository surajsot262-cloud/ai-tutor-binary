import { CheckCircle2, Compass, TrendingUp } from "lucide-react";
import type { MasteryLabel } from "@/lib/types";

interface BadgeStyle {
  containerClass: string;
  icon: typeof CheckCircle2;
  supportiveLine?: string;
}

const BADGE_STYLES: Record<MasteryLabel, BadgeStyle> = {
  "Demonstrated Understanding": {
    containerClass:
      "border-[var(--verified-border)] bg-[var(--verified-soft)] text-[var(--verified-text)]",
    icon: CheckCircle2,
  },
  Developing: {
    containerClass:
      "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]",
    icon: TrendingUp,
  },
  "Getting Started": {
    containerClass:
      "border-[var(--critical-border)] bg-[var(--critical-soft)] text-[var(--critical-text)]",
    icon: Compass,
    supportiveLine: "Great starting point — review each halving step below and try another run.",
  },
};

export function MasteryBadge({
  label,
  showSupportiveLine = false,
}: {
  label: MasteryLabel;
  showSupportiveLine?: boolean;
}) {
  const style = BADGE_STYLES[label];
  const Icon = style.icon;

  return (
    <div className="flex flex-col gap-1.5">
      <span
        className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${style.containerClass}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
      {showSupportiveLine && style.supportiveLine ? (
        <p className="text-xs text-[var(--text-muted)]">{style.supportiveLine}</p>
      ) : null}
    </div>
  );
}
