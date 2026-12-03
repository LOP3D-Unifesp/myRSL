import { Link } from "react-router-dom";
import { ExternalLink, FilePlus2 } from "lucide-react";
import { StatusBadge } from "@/components/article/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { SCREENING_STATUS_LABELS, isScreeningStatus, type ScreeningRecord, type ScreeningStatus } from "@/lib/screening";

const STATUS_TONE: Record<ScreeningStatus, "accepted" | "rejected" | "draft" | "pending"> = {
  accepted: "accepted",
  rejected: "rejected",
  duplicate: "draft",
  unclassified: "pending",
};

type Props = {
  record: ScreeningRecord;
  selected: boolean;
  onSelectedChange: (checked: boolean) => void;
  onDecide: () => void;
  onCreateArticle: () => void;
};

// Same card pattern as ArticleRow so both lists look and behave alike.
const ScreeningRecordCard = ({ record, selected, onSelectedChange, onDecide, onCreateArticle }: Props) => {
  const status = isScreeningStatus(record.status) ? record.status : "unclassified";
  const metaLine = [record.authors, record.journal].filter(Boolean).join(" - ");

  return (
    <Card
      role="listitem"
      data-state={selected ? "selected" : undefined}
      className="border-border/70 bg-card/80 shadow-sm transition-shadow hover:shadow-md data-[state=selected]:border-primary/50 data-[state=selected]:bg-primary/5"
    >
      <CardContent className="py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Checkbox
              className="mt-1"
              aria-label={`Select ${record.title ?? "record"}`}
              checked={selected}
              onCheckedChange={(checked) => onSelectedChange(checked === true)}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="line-clamp-2 max-w-full text-left text-base font-semibold text-foreground hover:underline"
                  onClick={onDecide}
                >
                  {record.title ?? "(no title)"}
                </button>
                {record.year ? <Badge variant="secondary" className="text-[11px]">{record.year}</Badge> : null}
                <StatusBadge tone={STATUS_TONE[status]}>{SCREENING_STATUS_LABELS[status]}</StatusBadge>
              </div>

              {record.abstract ? <p className="line-clamp-2 text-sm text-foreground/80">{record.abstract}</p> : null}

              <div className="flex flex-wrap items-center gap-2">
                <span className="max-w-full truncate text-sm text-muted-foreground">{metaLine || "No metadata"}</span>
                {record.source_database ? <Badge variant="outline" className="text-[11px]">{record.source_database}</Badge> : null}
                {record.citation_count != null ? <Badge variant="secondary" className="font-mono text-[11px]">{record.citation_count} cited</Badge> : null}
                {record.criterion_code ? <Badge variant="outline" className="text-[11px]">{record.criterion_code}</Badge> : null}
                {record.url ? (
                  <a href={record.url} target="_blank" rel="noreferrer" aria-label="Open record" className="text-muted-foreground hover:text-foreground">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 self-end sm:self-auto">
            <Button size="sm" variant="outline" onClick={onDecide}>Decide</Button>
            {record.article_id ? (
              <Button size="sm" variant="ghost" asChild>
                <Link to={`/articles/${record.article_id}`}>Article</Link>
              </Button>
            ) : status === "accepted" ? (
              <Button size="sm" variant="ghost" onClick={onCreateArticle} aria-label={`Create article from ${record.title}`}>
                <FilePlus2 className="mr-1 h-4 w-4" />Create
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ScreeningRecordCard;
