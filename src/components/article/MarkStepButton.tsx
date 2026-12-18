import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { done: boolean; label: string; doneLabel: string; disabled?: boolean; onToggle: () => void };

// Marks the current reviewer's own verification step, or undoes it.
export function MarkStepButton({ done, label, doneLabel, disabled, onToggle }: Props) {
  return (
    <Button type="button" variant={done ? "outline" : "default"} size="sm" disabled={disabled} onClick={onToggle}>
      {done ? <CheckCircle2 className="mr-1 h-4 w-4" /> : null}
      {done ? `${doneLabel} (undo)` : label}
    </Button>
  );
}
