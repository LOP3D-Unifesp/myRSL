import { useState } from "react";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getPdfAccessUrl } from "@/lib/pdf-storage";
import { RETRIEVAL_LABELS, RETRIEVAL_STATUSES } from "@/lib/record-retrieval";
import type { ScreeningRecord } from "@/lib/screening";

const NOT_SOUGHT = "__none__";

type Props = {
  record: ScreeningRecord;
  onChange: (patch: Partial<Pick<ScreeningRecord, "retrieval_status" | "retrieval_note" | "pdf_path">>) => Promise<void>;
  onUpload: (file: File) => Promise<void>;
};

// Where the full text of a record stands: status, attempts and the PDF both reviewers read.
const RetrievalPanel = ({ record, onChange, onUpload }: Props) => {
  const [note, setNote] = useState(record.retrieval_note ?? "");
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      await onUpload(file);
    } finally {
      setUploading(false);
    }
  };

  const open = async () => {
    // Opened before waiting, so the browser does not block the new tab.
    const tab = window.open("", "_blank");
    const url = await getPdfAccessUrl(record.pdf_path);
    if (url && tab) tab.location.href = url;
    else tab?.close();
  };

  return (
    <div className="space-y-2 border-t pt-3">
      <p className="text-base font-medium text-muted-foreground">Full-text retrieval</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select
          value={record.retrieval_status ?? NOT_SOUGHT}
          onValueChange={(value) => onChange({ retrieval_status: value === NOT_SOUGHT ? null : value })}
        >
          <SelectTrigger aria-label="Retrieval status" className="sm:w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NOT_SOUGHT}>Not sought yet</SelectItem>
            {RETRIEVAL_STATUSES.map((status) => <SelectItem key={status} value={status}>{RETRIEVAL_LABELS[status]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input
          className="flex-1"
          aria-label="Retrieval attempts"
          placeholder="Attempts (e.g. library loan, e-mail to author on 12/12)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => { if (note.trim() !== (record.retrieval_note ?? "")) void onChange({ retrieval_note: note.trim() || null }); }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {record.pdf_path ? (
          <>
            <Button size="sm" variant="outline" onClick={open}><FileText className="mr-1 h-4 w-4" />View PDF</Button>
            <ConfirmDeleteDialog
              title="Remove this PDF?"
              description="The PDF is detached from the record. You would need to upload it again."
              confirmLabel="Remove"
              onConfirm={() => void onChange({ pdf_path: null })}
            >
              <Button size="sm" variant="ghost"><Trash2 className="mr-1 h-4 w-4" />Remove PDF</Button>
            </ConfirmDeleteDialog>
          </>
        ) : (
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".pdf"
              className="hidden"
              aria-label="Upload PDF"
              disabled={uploading}
              onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); }}
            />
            <Button size="sm" variant="outline" asChild>
              <span>
                {uploading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" />}
                {uploading ? "Uploading..." : "Upload PDF"}
              </span>
            </Button>
          </label>
        )}
      </div>
    </div>
  );
};

export default RetrievalPanel;
