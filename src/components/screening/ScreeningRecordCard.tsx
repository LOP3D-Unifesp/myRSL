import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, FilePlus2 } from "lucide-react";
import { StatusBadge } from "@/components/article/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { documentCategoryLabel } from "@/lib/document-types";
import type { ProtocolCriterion } from "@/lib/protocol";
import {
  SCREENING_STATUS_LABELS,
  isScreeningStatus,
  type ScreeningDecision,
  type ScreeningRecord,
  type ScreeningStatus,
} from "@/lib/screening";

const NO_CRITERION = "__none__";

const STATUS_TONE: Record<ScreeningStatus, "accepted" | "rejected" | "draft" | "pending"> = {
  accepted: "accepted",
  rejected: "rejected",
  duplicate: "draft",
  unclassified: "pending",
};

const DECISION_BUTTONS: Array<{ status: ScreeningStatus; label: string }> = [
  { status: "accepted", label: "Accept" },
  { status: "rejected", label: "Reject" },
  { status: "duplicate", label: "Duplicate" },
  { status: "unclassified", label: "Reset" },
];

const ABSTRACT_CLAMP_CHARS = 600;

type Props = {
  record: ScreeningRecord;
  criteria: ProtocolCriterion[];
  selected: boolean;
  onSelectedChange: (checked: boolean) => void;
  onSave: (id: string, decision: ScreeningDecision) => Promise<void>;
  onCreateArticle: () => void;
};

// Full record card: everything needed to decide is visible and the decision is saved in place.
const ScreeningRecordCard = ({ record, criteria, selected, onSelectedChange, onSave, onCreateArticle }: Props) => {
  const savedStatus = isScreeningStatus(record.status) ? record.status : "unclassified";
  const [status, setStatus] = useState<ScreeningStatus>(savedStatus);
  const [criterion, setCriterion] = useState(record.criterion_code ?? NO_CRITERION);
  const [comments, setComments] = useState(record.comments ?? "");
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setStatus(savedStatus);
    setCriterion(record.criterion_code ?? NO_CRITERION);
    setComments(record.comments ?? "");
  }, [record.id, savedStatus, record.criterion_code, record.comments]);

  // Accepted records cite an inclusion criterion, rejected ones an exclusion criterion.
  const kind = status === "accepted" ? "inclusion" : status === "rejected" ? "exclusion" : null;
  const options = kind ? criteria.filter((item) => item.kind === kind) : [];
  const nextCriterion = kind && criterion !== NO_CRITERION ? criterion : null;
  const nextComments = comments.trim() || null;
  const dirty = status !== savedStatus || nextCriterion !== record.criterion_code || nextComments !== (record.comments ?? null);

  const savedCriterion = criteria.find((item) => item.code === record.criterion_code) ?? null;
  const abstract = record.abstract ?? "";
  const longAbstract = abstract.length > ABSTRACT_CLAMP_CHARS;
  const meta = [record.journal, record.year].filter(Boolean).join(" · ");
  const typeLabel = record.document_type ? documentCategoryLabel(record.document_type) : null;

  const save = async () => {
    setSaving(true);
    try {
      await onSave(record.id, { status, criterion_code: nextCriterion, comments: nextComments });
    } catch {
      // the page already reported the error; keep the draft so nothing is lost
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      role="listitem"
      data-state={selected ? "selected" : undefined}
      className="border-border/70 bg-card/80 shadow-sm transition-shadow hover:shadow-md data-[state=selected]:border-primary/50 data-[state=selected]:bg-primary/5"
    >
      <CardContent className="space-y-4 py-5">
        <div className="flex items-start gap-3">
          <Checkbox
            className="mt-1.5"
            aria-label={`Select ${record.title ?? "record"}`}
            checked={selected}
            onCheckedChange={(checked) => onSelectedChange(checked === true)}
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold leading-snug text-foreground">{record.title ?? "(no title)"}</h3>
              <StatusBadge tone={STATUS_TONE[savedStatus]}>{SCREENING_STATUS_LABELS[savedStatus]}</StatusBadge>
            </div>
            {savedCriterion ? (
              <p className="rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-sm">
                <span className="font-semibold">{savedStatus === "accepted" ? "Inclusion" : "Exclusion"} criterion {savedCriterion.code}:</span>{" "}
                {savedCriterion.text}
              </p>
            ) : record.criterion_code ? (
              <p className="text-sm text-muted-foreground">Criterion {record.criterion_code}</p>
            ) : null}
            {record.authors ? <p className="text-base text-foreground/90">{record.authors}</p> : null}
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {meta ? <span>{meta}</span> : null}
              {typeLabel ? (
                <Badge variant="secondary" className="text-xs" title={`Type in the file: ${record.document_type}`}>{typeLabel}</Badge>
              ) : null}
              {record.source_database ? <Badge variant="outline" className="text-xs">{record.source_database}</Badge> : null}
              <Badge variant="secondary" className="font-mono text-xs" title={record.citation_source ? `Source: ${record.citation_source}` : undefined}>
                {record.citation_count != null ? `${record.citation_count} cited` : "Citations n/a"}
              </Badge>
              {record.doi ? (
                <a href={`https://doi.org/${record.doi}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                  DOI <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
              {record.url ? (
                <a href={record.url} target="_blank" rel="noreferrer" aria-label="Open record" className="inline-flex items-center gap-1 underline">
                  Link <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {record.article_id ? (
              <Button size="sm" variant="ghost" asChild>
                <Link to={`/articles/${record.article_id}`}>Article</Link>
              </Button>
            ) : savedStatus === "accepted" ? (
              <Button size="sm" variant="ghost" onClick={onCreateArticle} aria-label={`Create article from ${record.title}`}>
                <FilePlus2 className="mr-1 h-4 w-4" />Create
              </Button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
          {record.keywords ? <p className="text-sm"><span className="font-medium">Keywords:</span> {record.keywords}</p> : null}
          <p className="text-sm font-medium">Abstract</p>
          {abstract ? (
            <>
              <p className="whitespace-pre-line text-base leading-relaxed">
                {expanded || !longAbstract ? abstract : `${abstract.slice(0, ABSTRACT_CLAMP_CHARS).trimEnd()}…`}
              </p>
              {longAbstract ? (
                <Button variant="link" className="h-auto p-0 text-sm" onClick={() => setExpanded((value) => !value)}>
                  {expanded ? "Show less" : "Show full abstract"}
                </Button>
              ) : null}
            </>
          ) : (
            <p className="text-base text-muted-foreground">No abstract available for this record.</p>
          )}
        </div>

        <div className="space-y-3 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-1 text-sm font-medium text-muted-foreground">Decision</span>
            {DECISION_BUTTONS.map((item) => (
              <Button
                key={item.status}
                type="button"
                variant={status === item.status ? "default" : "outline"}
                className={status === item.status ? "" : "border-border/70"}
                aria-pressed={status === item.status}
                onClick={() => { setStatus(item.status); setCriterion(NO_CRITERION); }}
              >
                {item.label}
              </Button>
            ))}
          </div>

          {kind ? (
            <div className="space-y-1.5">
              <span className="px-1 text-sm font-medium text-muted-foreground">
                {kind === "inclusion" ? "Inclusion criterion" : "Exclusion criterion"}
              </span>
              <Select value={criterion} onValueChange={setCriterion}>
                <SelectTrigger
                  className="h-auto min-h-10 whitespace-normal py-2 text-left leading-snug [&>span]:line-clamp-none"
                  aria-label={kind === "inclusion" ? "Inclusion criterion" : "Exclusion criterion"}
                >
                  <SelectValue placeholder="Select a criterion" />
                </SelectTrigger>
                <SelectContent className="max-w-[min(42rem,92vw)]">
                  <SelectItem value={NO_CRITERION} className="items-start whitespace-normal py-2 leading-snug">Not specified</SelectItem>
                  {options.map((item) => (
                    <SelectItem key={item.code} value={item.code} className="items-start whitespace-normal py-2 leading-snug">
                      <span className="font-semibold">{item.code}</span> - {item.text}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Textarea
              rows={1}
              className="min-h-10 flex-1"
              placeholder="Comments (optional)"
              aria-label="Comments"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
            <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving..." : "Save decision"}</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ScreeningRecordCard;
