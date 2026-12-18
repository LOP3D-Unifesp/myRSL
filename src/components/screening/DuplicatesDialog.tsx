import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SCREENING_STATUS_LABELS, isScreeningStatus, type BulkScreeningTarget } from "@/lib/screening";
import type { DuplicateGroup } from "@/lib/screening-duplicates";

type Props = {
  open: boolean;
  groups: DuplicateGroup[];
  onOpenChange: (open: boolean) => void;
  onApply: (targets: BulkScreeningTarget[]) => Promise<void>;
};

const DuplicatesDialog = ({ open, groups, onOpenChange, onApply }: Props) => {
  const [keepOverrides, setKeepOverrides] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    if (open) {
      setKeepOverrides({});
      setSkipped(new Set());
      setReviewing(false);
    }
  }, [open]);

  // Records proposed as duplicates. A record with a linked article is never proposed.
  const targets = useMemo(() => {
    const result: BulkScreeningTarget[] = [];
    for (const group of groups) {
      if (skipped.has(group.key)) continue;
      const keepId = keepOverrides[group.key] ?? group.keepId;
      for (const record of group.records) {
        if (record.id === keepId || record.article_id) continue;
        result.push({ id: record.id, status: record.status, article_id: record.article_id });
      }
    }
    return result;
  }, [groups, keepOverrides, skipped]);

  const toggleGroup = (key: string, checked: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (checked) next.delete(key);
      else next.add(key);
      return next;
    });

  const apply = async () => {
    setSaving(true);
    try {
      await onApply(targets);
      onOpenChange(false);
    } catch {
      // the caller already showed an error; keep the dialog open so nothing is lost
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Find duplicates</DialogTitle>
          <DialogDescription>
            {groups.length === 0
              ? "No duplicates found."
              : `${groups.length} ${groups.length === 1 ? "paper appears" : "papers appear"} more than once (same DOI, or same title and year). One copy of each stays in the list; ${targets.length} extra ${targets.length === 1 ? "copy" : "copies"} will be marked as duplicate.`}
          </DialogDescription>
        </DialogHeader>

        {groups.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button onClick={apply} disabled={saving || targets.length === 0}>
              {saving ? "Applying..." : `Mark ${targets.length} extra ${targets.length === 1 ? "copy" : "copies"} as duplicate`}
            </Button>
            <Button variant="link" aria-expanded={reviewing} onClick={() => setReviewing((value) => !value)}>
              {reviewing ? "Hide the list" : "Review one by one"}
            </Button>
          </div>
        ) : null}

        <div className="space-y-3">
          {(reviewing ? groups : []).map((group) => {
            const keepId = keepOverrides[group.key] ?? group.keepId;
            const included = !skipped.has(group.key);
            return (
              <div key={group.key} className={`rounded-lg border p-3 ${included ? "" : "opacity-50"}`}>
                <label className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox checked={included} onCheckedChange={(checked) => toggleGroup(group.key, checked === true)} aria-label="Include this group" />
                  {group.reason === "doi" ? "Same DOI" : "Same title and year"} · {group.records.length} records
                </label>
                <div className="space-y-1.5">
                  {group.records.map((record) => {
                    const isKeep = record.id === keepId;
                    return (
                      <label key={record.id} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 hover:bg-muted/40">
                        <input
                          type="radio"
                          name={`keep-${group.key}`}
                          className="mt-1"
                          checked={isKeep}
                          onChange={() => setKeepOverrides((current) => ({ ...current, [group.key]: record.id }))}
                          aria-label={`Keep ${record.title ?? "record"}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-medium">{record.title ?? "(no title)"}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>{record.source_database ?? "-"}</span>
                            <span>{record.year ?? "-"}</span>
                            {record.citation_count != null ? <span>{record.citation_count} cited</span> : null}
                            <Badge variant="outline" className="text-[10px]">
                              {isScreeningStatus(record.status) ? SCREENING_STATUS_LABELS[record.status] : record.status}
                            </Badge>
                            {record.article_id ? <Badge variant="secondary" className="text-[10px]">Has article</Badge> : null}
                            {isKeep ? <Badge className="text-[10px]">Keep</Badge> : null}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DuplicatesDialog;
