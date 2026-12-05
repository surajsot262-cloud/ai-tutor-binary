import type { ReactNode } from "react";

export type CodeVariant =
  | "keyword"
  | "variable"
  | "number"
  | "label"
  | "punctuation"
  | "comment";

const VARIANT_CLASSES: Record<CodeVariant, string> = {
  keyword: "text-[var(--indigo-text)] font-medium",
  variable: "text-[var(--cyan)]",
  number: "text-[var(--warning-text)]",
  label: "text-[var(--verified-text)]",
  punctuation: "text-[var(--text-muted)]",
  comment: "text-[var(--text-muted)] italic opacity-85",
};

export function Code({
  variant,
  children,
  className = "",
}: {
  variant: CodeVariant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={`font-mono-tabular ${VARIANT_CLASSES[variant]} ${className}`}>
      {children}
    </span>
  );
}
