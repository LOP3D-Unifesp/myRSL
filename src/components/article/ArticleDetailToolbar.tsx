import { Link } from "react-router-dom";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { ClipboardCheck, FileText, Table2, Loader2, Pencil, RefreshCw, Sparkles, Trash2, Upload } from "lucide-react";

type Props = {
  panel: "extraction" | "qa" | null;
  pdfMissing: boolean;
  chartingCount: string;
  pdfAccessUrl: string | null;
  hasPdfUrl: boolean;
  articleId: string;
  extracting: boolean;
  uploadingPdf: boolean;
  removingPdf: boolean;
  onTogglePanel: (mode: "extraction" | "qa") => void;
  onViewPdf: () => void;
  onUploadPdf: (file: File) => void;
  onExtractFromPdf: () => void;
  onRemovePdf: () => void;
};

export function ArticleDetailToolbar({ panel, pdfMissing, chartingCount, pdfAccessUrl, hasPdfUrl, articleId, extracting, uploadingPdf, removingPdf, onTogglePanel, onViewPdf, onUploadPdf, onExtractFromPdf, onRemovePdf }: Props) {
  return (
    <div className="sticky top-2 z-20 rounded-lg border border-border/60 bg-background/90 px-2 py-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex flex-wrap items-center gap-2">
        {([["qa", "Quality assessment", ClipboardCheck], ["extraction", "Data extraction", Table2]] as const).map(([mode, label, Icon]) => (
          <Button
            key={mode}
            variant={panel === mode ? "default" : "outline"}
            size="sm"
            aria-pressed={panel === mode}
            onClick={() => onTogglePanel(mode)}
          >
            <Icon className="mr-1 h-4 w-4" /> {label}
            {mode === "extraction" ? <span className="ml-1.5 text-xs opacity-70">{chartingCount}</span> : null}
          </Button>
        ))}

        <Button asChild variant="outline" size="sm">
          <Link to={`/articles/${articleId}/edit`}>
            <Pencil className="mr-1 h-4 w-4" /> Edit Full Form
          </Link>
        </Button>

        {pdfMissing ? <span className="text-sm text-warning-foreground" role="status">PDF file not found</span> : null}

        {!hasPdfUrl || pdfMissing ? (
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadPdf(f); }}
              disabled={uploadingPdf}
            />
            <Button variant="outline" size="sm" asChild disabled={uploadingPdf}>
              <span>
                {uploadingPdf ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" />}
                {uploadingPdf ? "Uploading..." : "Upload PDF"}
              </span>
            </Button>
          </label>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={onViewPdf} disabled={!pdfAccessUrl}>
              <FileText className="mr-1 h-4 w-4" /> View PDF
            </Button>
            <Button variant="outline" size="sm" onClick={onExtractFromPdf} disabled={extracting || !pdfAccessUrl}>
              {extracting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1 h-4 w-4" />}
              {extracting ? "Extracting..." : "Extract from PDF"}
            </Button>
            <label className="cursor-pointer">
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadPdf(f); }}
                disabled={uploadingPdf}
              />
              <Button variant="outline" size="sm" asChild disabled={uploadingPdf}>
                <span>
                  {uploadingPdf ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
                  {uploadingPdf ? "Uploading..." : "Replace PDF"}
                </span>
              </Button>
            </label>
            <ConfirmDeleteDialog
              title="Remove this PDF?"
              description="The PDF is detached from the article. You would need to upload it again."
              confirmLabel="Remove"
              onConfirm={onRemovePdf}
            >
              <Button
                variant="outline"
                size="sm"
                disabled={removingPdf}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
              >
                {removingPdf ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}
                {removingPdf ? "Removing..." : "Remove PDF"}
              </Button>
            </ConfirmDeleteDialog>
          </>
        )}
      </div>
    </div>
  );
}
