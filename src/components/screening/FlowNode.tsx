import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  title: string;
  // Null means the stage has not started yet.
  value: number | null;
  tone?: "main" | "excluded";
  children?: ReactNode;
};

// One box of the PRISMA flow.
const FlowNode = ({ icon: Icon, title, value, tone = "main", children }: Props) => (
  <div
    className={cn(
      "flex h-full items-center gap-4 rounded-xl border bg-card p-4 shadow-sm",
      tone === "main" ? "border-primary/40" : "border-destructive/30 bg-destructive/5",
      value == null && "border-dashed opacity-60 shadow-none",
    )}
  >
    <Icon aria-hidden className={cn("h-8 w-8 shrink-0", tone === "main" ? "text-primary" : "text-destructive")} />
    <div className="min-w-0 flex-1">
      <p className="text-base text-muted-foreground">{title}</p>
      <p className="text-2xl font-semibold">{value == null ? "–" : value.toLocaleString()}</p>
      {value != null && children ? <div className="mt-1 text-sm text-muted-foreground">{children}</div> : null}
    </div>
  </div>
);

export default FlowNode;
