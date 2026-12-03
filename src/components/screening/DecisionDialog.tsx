import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  SCREENING_STATUSES,
  SCREENING_STATUS_LABELS,
  isScreeningStatus,
  type ScreeningDecision,
  type ScreeningRecord,
  type ScreeningStatus,
} from "@/lib/screening";
import type { ProtocolCriterion } from "@/lib/protocol";

const NO_CRITERION = "__none__";

const SHORTCUT_STATUS: Record<string, ScreeningStatus> = { a: "accepted", r: "rejected", d: "duplicate", u: "unclassified" };

type Props = {
  record: ScreeningRecord | null;
  criteria: ProtocolCriterion[];
  position?: { index: number; total: number } | null;
  onClose: () => void;
  onSave: (id: string, decision: ScreeningDecision) => Promise<void>;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  // Called after a successful "Save & next"; the parent decides which record comes next.
  onSaved?: ((id: string) => void) | null;
};

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.getAttribute("role") === "combobox";
}

const DecisionDialog = ({ record, criteria, position, onClose, onSave, onPrev, onNext, onSaved }: Props) => {
  const [status, setStatus] = useState<ScreeningStatus>("unclassified");
  const [criterion, setCriterion] = useState<string>(NO_CRITERION);
  const [comments, setComments] = useState("");
  const [saving, setSaving] = useState(false);

  const recordId = record?.id;
  useEffect(() => {
    if (!record) return;
    setStatus(isScreeningStatus(record.status) ? record.status : "unclassified");
    setCriterion(record.criterion_code ?? NO_CRITERION);
    setComments(record.comments ?? "");
    // Reset the form only when a different record is shown, not when the same one is refreshed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId]);

  // Accepted records cite an inclusion criterion, rejected ones an exclusion criterion.
  const kind = status === "accepted" ? "inclusion" : status === "rejected" ? "exclusion" : null;
  const options = kind ? criteria.filter((item) => item.kind === kind) : [];

  const submit = async (andNext: boolean) => {
    if (!record) return;
    setSaving(true);
    try {
      await onSave(record.id, {
        status,
        criterion_code: kind && criterion !== NO_CRITERION ? criterion : null,
        comments: comments.trim() || null,
      });
      if (andNext && onSaved) onSaved(record.id);
      else onClose();
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!record) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        if (!saving) void submit(Boolean(onSaved));
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      const next = SHORTCUT_STATUS[event.key.toLowerCase()];
      if (next) {
        event.preventDefault();
        setStatus(next);
        setCriterion(NO_CRITERION);
      } else if (event.key === "ArrowRight" && onNext) {
        event.preventDefault();
        onNext();
      } else if (event.key === "ArrowLeft" && onPrev) {
        event.preventDefault();
        onPrev();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record, saving, status, criterion, comments, onNext, onPrev, onSaved]);

  const doiUrl = record?.doi ? `https://doi.org/${record.doi}` : null;
  const meta = [record?.journal, record?.year, record?.document_type].filter(Boolean).join(" · ");

  return (
    <Dialog open={Boolean(record)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6 text-lg leading-snug">{record?.title ?? "(no title)"}</DialogTitle>
          <DialogDescription>
            Screening decision{position ? ` · record ${position.index} of ${position.total}` : ""}
          </DialogDescription>
        </DialogHeader>

        {record ? (
          <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3">
            {record.authors ? <p className="text-sm">{record.authors}</p> : null}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {meta ? <span>{meta}</span> : null}
              {record.source_database ? <Badge variant="outline">{record.source_database}</Badge> : null}
              <Badge variant="secondary" title={record.citation_source ? `Source: ${record.citation_source}` : undefined}>
                {record.citation_count != null ? `${record.citation_count} citations` : "Citations: n/a"}
              </Badge>
              {doiUrl ? (
                <a href={doiUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                  DOI <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
              {record.url ? (
                <a href={record.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                  Link <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
            {record.keywords ? <p className="text-xs"><span className="font-medium">Keywords:</span> {record.keywords}</p> : null}
            <div>
              <p className="mb-1 text-xs font-medium">Abstract</p>
              <div className="max-h-64 overflow-y-auto whitespace-pre-line text-sm leading-relaxed">
                {record.abstract ?? <span className="text-muted-foreground">No abstract available for this record.</span>}
              </div>
            </div>
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="decision-status">Decision</Label>
              <Select value={status} onValueChange={(value) => { if (isScreeningStatus(value)) { setStatus(value); setCriterion(NO_CRITERION); } }}>
                <SelectTrigger id="decision-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SCREENING_STATUSES.map((item) => <SelectItem key={item} value={item}>{SCREENING_STATUS_LABELS[item]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {kind ? (
              <div className="space-y-2">
                <Label htmlFor="decision-criterion">{kind === "inclusion" ? "Inclusion criterion" : "Exclusion criterion"}</Label>
                <Select value={criterion} onValueChange={setCriterion}>
                  <SelectTrigger id="decision-criterion"><SelectValue placeholder="Select a criterion" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_CRITERION}>Not specified</SelectItem>
                    {options.map((item) => (
                      <SelectItem key={item.code} value={item.code}>
                        {item.code} - {item.text.length > 90 ? `${item.text.slice(0, 90)}...` : item.text}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="decision-comments">Comments</Label>
            <Textarea id="decision-comments" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} />
          </div>

          <p className="text-xs text-muted-foreground">
            Shortcuts: <kbd>A</kbd> accept · <kbd>R</kbd> reject · <kbd>D</kbd> duplicate · <kbd>U</kbd> unclassified · <kbd>←</kbd>/<kbd>→</kbd> navigate · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> save{onSaved ? " & next" : ""}
          </p>
        </div>

        <DialogFooter className="sm:justify-between">
          <div className="flex gap-2">
            {onPrev !== undefined ? (
              <Button variant="outline" size="icon" onClick={() => onPrev?.()} disabled={!onPrev || saving} aria-label="Previous record">
                <ChevronLeft className="h-4 w-4" />
              </Button>
            ) : null}
            {onNext !== undefined ? (
              <Button variant="outline" size="icon" onClick={() => onNext?.()} disabled={!onNext || saving} aria-label="Next record">
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button variant={onSaved ? "outline" : "default"} onClick={() => submit(false)} disabled={saving}>{saving ? "Saving..." : "Save decision"}</Button>
            {onSaved ? <Button onClick={() => submit(true)} disabled={saving}>Save &amp; next</Button> : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DecisionDialog;
