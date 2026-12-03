import { Badge } from "@/components/ui/badge";

type Tone = "warning" | "success" | "draft" | "pending" | "verified" | "accepted" | "rejected";

const toneClasses: Record<Tone, string> = {
  warning: "border-warning/40 bg-warning/20 text-warning-foreground",
  success: "border-success/40 bg-success/15 text-success",
  draft: "text-xs",
  pending: "border-warning/35 bg-warning/15 text-xs text-warning-foreground",
  verified: "border-accent/40 bg-accent/5 text-xs text-accent",
  accepted: "border-success/40 bg-success/15 text-xs text-success",
  rejected: "border-destructive/40 bg-destructive/10 text-xs text-destructive",
};

export function StatusBadge({ tone, children }: { tone: Tone; children: string }) {
  return (
    <Badge variant="outline" className={toneClasses[tone]}>
      {children}
    </Badge>
  );
}
