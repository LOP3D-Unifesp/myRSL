import { useState } from "react";
import { Button } from "@/components/ui/button";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SCREENING_STATUS_LABELS, type ScreeningStatus } from "@/lib/screening";
import type { ProtocolCriterion } from "@/lib/protocol";

const NO_CRITERION = "__none__";
const ACTIONS: ScreeningStatus[] = ["accepted", "rejected", "duplicate", "unclassified"];

export type BulkImpact = { decided: number; linked: number };

type Props = {
  selectedCount: number;
  filteredCount: number;
  allFilteredSelected: boolean;
  criteria: ProtocolCriterion[];
  busy: boolean;
  getImpact: (status: ScreeningStatus) => BulkImpact;
  onSelectAllFiltered: () => void;
  onClear: () => void;
  onApply: (status: ScreeningStatus, criterionCode: string | null) => Promise<void>;
};

const BulkActionBar = ({ selectedCount, filteredCount, allFilteredSelected, criteria, busy, getImpact, onSelectAllFiltered, onClear, onApply }: Props) => {
  const [criterion, setCriterion] = useState(NO_CRITERION);
  const [pending, setPending] = useState<ScreeningStatus | null>(null);
  // Accept and Reject need a criterion step first; Duplicate and Reset apply straight away.
  const [choice, setChoice] = useState<"accepted" | "rejected" | null>(null);

  if (selectedCount === 0) return null;

  const kind = (status: ScreeningStatus) => (status === "accepted" ? "inclusion" : status === "rejected" ? "exclusion" : null);
  const criterionFor = (status: ScreeningStatus) => (kind(status) && criterion !== NO_CRITERION ? criterion : null);
  const choiceKind = choice ? kind(choice) : null;
  const criterionOptions = criteria.filter((item) => item.kind === choiceKind);

  const run = async (status: ScreeningStatus) => {
    setPending(null);
    await onApply(status, criterionFor(status));
    setChoice(null);
    setCriterion(NO_CRITERION);
  };

  const request = (status: ScreeningStatus) => {
    const impact = getImpact(status);
    if (impact.decided > 0 || impact.linked > 0) setPending(status);
    else void run(status);
  };

  const chooseAction = (status: ScreeningStatus) => {
    if (status === "accepted" || status === "rejected") {
      setChoice((current) => (current === status ? null : status));
      setCriterion(NO_CRITERION);
    } else {
      setChoice(null);
      request(status);
    }
  };

  const impact = pending ? getImpact(pending) : null;

  return (
    <>
      <div role="toolbar" aria-label="Bulk actions" className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{selectedCount} selected</span>
          {!allFilteredSelected && filteredCount > selectedCount ? (
            <Button variant="link" size="sm" className="h-auto p-0" onClick={onSelectAllFiltered}>Select all {filteredCount}</Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onClear}>Clear</Button>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {ACTIONS.map((status) => (
              <Button
                key={status}
                variant={choice === status ? "default" : "outline"}
                disabled={busy}
                aria-pressed={choice === status}
                onClick={() => chooseAction(status)}
              >
                {status === "unclassified" ? "Reset" : SCREENING_STATUS_LABELS[status]}
              </Button>
            ))}
          </div>
        </div>

        {choice ? (
          <div className="flex flex-col gap-2 border-t border-primary/20 pt-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="px-1 text-sm font-medium text-muted-foreground">
                {choiceKind === "inclusion" ? "Inclusion criterion (optional)" : "Exclusion criterion (optional)"}
              </span>
              <Select value={criterion} onValueChange={setCriterion}>
                <SelectTrigger
                  className="h-auto min-h-10 whitespace-normal bg-background py-2 text-left leading-snug [&>span]:line-clamp-none"
                  aria-label={choiceKind === "inclusion" ? "Inclusion criterion for the batch" : "Exclusion criterion for the batch"}
                >
                  <SelectValue placeholder="Select a criterion" />
                </SelectTrigger>
                <SelectContent className="max-w-[var(--radix-select-trigger-width)]">
                  <SelectItem value={NO_CRITERION} className="items-start whitespace-normal py-2 leading-snug">Not specified</SelectItem>
                  {criterionOptions.map((item) => (
                    <SelectItem key={item.code} value={item.code} className="items-start whitespace-normal py-2 leading-snug">
                      <span className="font-semibold">{item.code}</span> - {item.text}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button disabled={busy} onClick={() => request(choice)}>
              Apply {SCREENING_STATUS_LABELS[choice].toLowerCase()} to {selectedCount}
            </Button>
          </div>
        ) : null}
      </div>

      <AlertDialog open={pending !== null} onOpenChange={(open) => { if (!open) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark {selectedCount} records as {pending ? SCREENING_STATUS_LABELS[pending].toLowerCase() : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              {impact?.decided ? `${impact.decided} already have a different decision and will be overwritten. ` : ""}
              {impact?.linked ? `${impact.linked} have a linked article; the link is removed but the article is kept.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => pending && void run(pending)}>Apply</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default BulkActionBar;
