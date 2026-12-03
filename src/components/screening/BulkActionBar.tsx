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

  if (selectedCount === 0) return null;

  const kind = (status: ScreeningStatus) => (status === "accepted" ? "inclusion" : status === "rejected" ? "exclusion" : null);
  const criterionFor = (status: ScreeningStatus) => (kind(status) && criterion !== NO_CRITERION ? criterion : null);
  const criterionOptions = criteria.filter((item) => item.kind === "inclusion" || item.kind === "exclusion");

  const run = async (status: ScreeningStatus) => {
    setPending(null);
    await onApply(status, criterionFor(status));
  };

  const request = (status: ScreeningStatus) => {
    const impact = getImpact(status);
    if (impact.decided > 0 || impact.linked > 0) setPending(status);
    else void run(status);
  };

  const impact = pending ? getImpact(pending) : null;

  return (
    <>
      <div role="toolbar" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
        <span className="text-sm font-medium">{selectedCount} selected</span>
        {!allFilteredSelected && filteredCount > selectedCount ? (
          <Button variant="link" size="sm" className="h-auto p-0" onClick={onSelectAllFiltered}>Select all {filteredCount}</Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={onClear}>Clear</Button>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select value={criterion} onValueChange={setCriterion}>
            <SelectTrigger className="h-8 w-56" aria-label="Criterion for the batch"><SelectValue placeholder="Criterion (optional)" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CRITERION}>No criterion</SelectItem>
              {criterionOptions.map((item) => (
                <SelectItem key={item.code} value={item.code}>
                  {item.code} - {item.text.length > 50 ? `${item.text.slice(0, 50)}...` : item.text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {ACTIONS.map((status) => (
            <Button key={status} size="sm" variant="outline" disabled={busy} onClick={() => request(status)}>
              {status === "unclassified" ? "Reset" : SCREENING_STATUS_LABELS[status]}
            </Button>
          ))}
        </div>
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
