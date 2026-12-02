import { useEffect, useRef, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useImportProtocolFile, useDeleteProtocolDatabaseFile, useProtocolDatabaseFiles } from "@/hooks/useProtocolDatabases";
import { toast } from "sonner";
import type { ProtocolDatabase, ProtocolDatabaseWriteInput } from "@/lib/protocol";

type Props = {
  open: boolean;
  database: ProtocolDatabase | null;
  existingNames: string[];
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ProtocolDatabaseWriteInput, id?: string) => Promise<void>;
};

const DatabaseDialog = ({ open, database, existingNames, onOpenChange, onSubmit }: Props) => {
  const [name, setName] = useState("");
  const [searchedAt, setSearchedAt] = useState("");
  const [results, setResults] = useState("");
  const [searchString, setSearchString] = useState("");
  const [url, setUrl] = useState("");
  const [searchField, setSearchField] = useState("");
  const [languageFiltered, setLanguageFiltered] = useState(false);
  const [searchNotes, setSearchNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEditing = Boolean(database?.id);
  const { data: files = [], isLoading: loadingFiles } = useProtocolDatabaseFiles(database?.id ?? null);
  const importMutation = useImportProtocolFile(database?.id ?? "", (name || database?.name) ?? "");
  const deleteMutation = useDeleteProtocolDatabaseFile(database?.id ?? "");

  useEffect(() => {
    if (!open) return;
    setName(database?.name ?? "");
    setSearchedAt(database?.searched_at ?? "");
    setResults(database?.results_count != null ? String(database.results_count) : "");
    setSearchString(database?.search_string ?? "");
    setUrl(database?.url ?? "");
    setSearchField((database as ProtocolDatabase & { search_field?: string | null })?.search_field ?? "");
    setLanguageFiltered((database as ProtocolDatabase & { language_filtered?: boolean })?.language_filtered ?? false);
    setSearchNotes((database as ProtocolDatabase & { search_notes?: string | null })?.search_notes ?? "");
  }, [open, database]);

  const trimmed = name.trim();
  const duplicate = existingNames.some(
    (existing) => existing.toLowerCase() === trimmed.toLowerCase() && existing !== database?.name,
  );
  const error = !trimmed ? "Database name is required." : duplicate ? "A database with this name already exists." : null;

  const submit = async () => {
    if (error) return;
    setSaving(true);
    try {
      await onSubmit(
        {
          name: trimmed,
          search_string: searchString.trim() || null,
          url: url.trim() || null,
          searched_at: searchedAt || null,
          results_count: results.trim() ? Number(results) : null,
          search_field: searchField.trim() || null,
          language_filtered: languageFiltered,
          search_notes: searchNotes.trim() || null,
        },
        database?.id,
      );
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !database?.id) return;
    e.target.value = "";
    try {
      const result = await importMutation.mutateAsync(file);
      toast.success(
        `Import complete: ${result.imported} new, ${result.skipped} skipped, ${result.crossdb} cross-DB`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    }
  };

  const handleDelete = async (id: string, storagePath: string) => {
    try {
      await deleteMutation.mutateAsync({ id, storagePath });
      toast.success("File removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{database ? "Edit database" : "Add database"}</DialogTitle>
          <DialogDescription>Saved immediately, separately from the rest of the protocol.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Basic info */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="db-name">Database</Label>
              <Input id="db-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Scopus" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="db-date">Search date</Label>
              <Input id="db-date" type="date" value={searchedAt} onChange={(e) => setSearchedAt(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="db-results">Results</Label>
              <Input id="db-results" type="number" min={0} value={results} onChange={(e) => setResults(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="db-url">Address</Label>
              <Input id="db-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="db-field">Search field / mode</Label>
              <Input
                id="db-field"
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
                placeholder="e.g. TITLE-ABS-KEY"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="db-lang"
              checked={languageFiltered}
              onCheckedChange={(v) => setLanguageFiltered(Boolean(v))}
            />
            <Label htmlFor="db-lang" className="cursor-pointer font-normal">
              Language filter applied at database level
            </Label>
          </div>

          <div className="space-y-2">
            <Label htmlFor="db-notes">Notes</Label>
            <Textarea
              id="db-notes"
              rows={2}
              value={searchNotes}
              onChange={(e) => setSearchNotes(e.target.value)}
              placeholder="Observations about this search execution…"
            />
          </div>

          {name && error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

          <div className="space-y-2">
            <Label htmlFor="db-string">Search string</Label>
            <Textarea id="db-string" rows={6} className="font-mono text-sm" value={searchString} onChange={(e) => setSearchString(e.target.value)} />
          </div>

          {/* Import section — only available when editing an existing database */}
          {isEditing && (
            <>
              <Separator />
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <Label>Import records from file</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={importMutation.isPending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="mr-1.5 h-4 w-4" />
                    {importMutation.isPending ? "Importing…" : "Upload .bib / .nbib / .ris"}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".bib,.nbib,.ris,.csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Articles with the same DOI from the same database are skipped. Cross-database duplicates are imported and can be deduplicated later.
                </p>

                {loadingFiles ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : files.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No files imported yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {files.map((f) => (
                      <li key={f.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate font-medium">{f.file_name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {f.records_total ?? "?"} total · {f.records_imported ?? "?"} new · {f.records_skipped ?? "?"} skipped
                          {(f.records_crossdb ?? 0) > 0 ? ` · ${f.records_crossdb} cross-DB` : ""}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="shrink-0"
                          aria-label={`Remove ${f.file_name}`}
                          disabled={deleteMutation.isPending}
                          onClick={() => void handleDelete(f.id, f.storage_path)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={Boolean(error) || saving}>{saving ? "Saving…" : "Save database"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DatabaseDialog;
