import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ProtocolCriterion } from "@/lib/protocol";
import type { BulkSelection } from "@/pages/Screening";

const NO_CRITERION = "__none__";

// Actions with "asksCriterion" offer an exclusion criterion before applying.
export type BulkAction = { label: string; asksCriterion?: boolean; run: (criterionCode: string | null) => Promise<void> };

// Several records at once. For decisions this is still only my own vote on each one.
const DualBulkBar = ({ selection, actions, criteria }: { selection: BulkSelection; actions: BulkAction[]; criteria: ProtocolCriterion[] }) => {
  const [choice, setChoice] = useState<string | null>(null);
  const [criterion, setCriterion] = useState(NO_CRITERION);
  const [pending, setPending] = useState<BulkAction | null>(null);
  const [busy, setBusy] = useState(false);
  const count = selection.selected.length;
  if (count === 0) return null;

  const chosen = actions.find((action) => action.label === choice);
  const code = pending?.asksCriterion && criterion !== NO_CRITERION ? criterion : null;

  const choose = (action: BulkAction) => {
    setCriterion(NO_CRITERION);
    if (action.asksCriterion) setChoice((current) => (current === action.label ? null : action.label));
    else {
      setChoice(null);
      setPending(action);
    }
  };

  const confirm = async (action: BulkAction) => {
    setBusy(true);
    try {
      await action.run(code);
      setChoice(null);
      selection.clear();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
      <span className="text-base font-medium">{count} selected</span>
      {count < selection.filteredCount ? (
        <Button variant="link" size="sm" onClick={selection.selectAllFiltered}>Select all {selection.filteredCount}</Button>
      ) : null}
      {actions.map((action) => (
        <Button
          key={action.label}
          size="sm"
          variant={choice === action.label ? "default" : "outline"}
          aria-pressed={action.asksCriterion ? choice === action.label : undefined}
          disabled={busy}
          onClick={() => choose(action)}
        >
          {action.label}
        </Button>
      ))}
      <Button size="sm" variant="ghost" onClick={selection.clear}>Clear selection</Button>

      {chosen?.asksCriterion ? (
        <div className="flex w-full flex-col gap-2 border-t border-primary/20 pt-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <span className="px-1 text-base font-medium text-muted-foreground">Exclusion criterion (optional)</span>
            <Select value={criterion} onValueChange={setCriterion}>
              <SelectTrigger aria-label="Exclusion criterion for the batch" className="h-auto min-h-10 whitespace-normal bg-background py-2 text-left leading-snug [&>span]:line-clamp-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-w-[var(--radix-select-trigger-width)]">
                <SelectItem value={NO_CRITERION}>Not specified</SelectItem>
                {criteria.filter((item) => item.kind === "exclusion").map((item) => (
                  <SelectItem key={item.code} value={item.code} className="items-start whitespace-normal py-2 leading-snug">
                    <span className="font-semibold">{item.code}</span> - {item.text}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button disabled={busy} onClick={() => setPending(chosen)}>Apply {chosen.label.toLowerCase()} to {count}</Button>
        </div>
      ) : null}

      <AlertDialog open={pending != null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.label}: {count} records?</AlertDialogTitle>
            <AlertDialogDescription>
              This applies to every selected record{code ? `, with criterion ${code}` : ""}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => pending && confirm(pending)}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DualBulkBar;
