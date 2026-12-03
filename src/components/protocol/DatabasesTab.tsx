import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DatabaseDialog from "@/components/protocol/DatabaseDialog";
import { useProtocolDatabaseFiles } from "@/hooks/useProtocolDatabases";
import type { ProtocolDatabase, ProtocolDatabaseWriteInput } from "@/lib/protocol";
import type { SourceCounts } from "@/lib/screening";

type Props = {
  databases: ProtocolDatabase[];
  sourceCounts?: Map<string, SourceCounts>;
  onSave: (input: ProtocolDatabaseWriteInput, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

const STATUS_PARTS: Array<{ key: "unclassified" | "accepted" | "rejected" | "duplicate"; label: string }> = [
  { key: "unclassified", label: "pending" },
  { key: "accepted", label: "accepted" },
  { key: "rejected", label: "rejected" },
  { key: "duplicate", label: "duplicate" },
];

const RecordsCell = ({ counts, found }: { counts?: SourceCounts; found: number | null }) => {
  const summary = counts
    ? STATUS_PARTS.filter((part) => counts[part.key] > 0).map((part) => `${counts[part.key]} ${part.label}`).join(" · ")
    : "";
  return (
    <div className="space-y-0.5">
      <p className="text-base">
        <span className="font-semibold">{(counts?.total ?? 0).toLocaleString()}</span>
        {found != null ? <span className="text-muted-foreground"> of {found.toLocaleString()} found</span> : null}
      </p>
      {summary ? <p className="text-sm text-muted-foreground">{summary}</p> : null}
    </div>
  );
};

type FileBadgeProps = { databaseId: string; onClick: () => void };

const FileCount = ({ databaseId, onClick }: FileBadgeProps) => {
  const { data: files = [] } = useProtocolDatabaseFiles(databaseId);
  if (files.length === 0) return null;
  return (
    <button type="button" className="text-sm text-muted-foreground underline-offset-2 hover:underline" onClick={onClick}>
      {files.length} {files.length === 1 ? "file" : "files"}
    </button>
  );
};

const DatabasesTab = ({ databases, sourceCounts, onSave, onDelete }: Props) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProtocolDatabase | null>(null);
  const [removing, setRemoving] = useState<ProtocolDatabase | null>(null);

  const openDialog = (database: ProtocolDatabase | null) => {
    setEditing(database);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Databases listed here are the options for the Source Database field of each article.</p>
        <Button onClick={() => openDialog(null)}><Plus className="mr-1 h-4 w-4" />Add database</Button>
      </div>

      {databases.length === 0 ? (
        <div className="rounded-md border border-dashed px-4 py-10 text-center">
          <p className="font-medium">No databases yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add Scopus, IEEE, ACM, PubMed… with the search string used in each.</p>
          <Button className="mt-4" onClick={() => openDialog(null)}><Plus className="mr-1 h-4 w-4" />Add database</Button>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Database</TableHead>
              <TableHead>Records</TableHead>
              <TableHead>Search</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {databases.map((database) => (
              <TableRow key={database.id}>
                <TableCell className="align-top">
                  <p className="text-base font-medium">
                    {database.url ? (
                      <a href={database.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                        {database.name}
                      </a>
                    ) : (
                      database.name
                    )}
                  </p>
                  <FileCount databaseId={database.id} onClick={() => openDialog(database)} />
                </TableCell>
                <TableCell className="align-top">
                  <RecordsCell counts={sourceCounts?.get(database.name)} found={database.results_count} />
                </TableCell>
                <TableCell className="max-w-0 align-top">
                  <p className="truncate text-sm text-muted-foreground">
                    {[database.search_field, database.searched_at].filter(Boolean).join(" · ") || "-"}
                    {database.language_filtered ? " · language filter" : ""}
                  </p>
                  {database.search_string ? (
                    <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground" title={database.search_string}>{database.search_string}</p>
                  ) : null}
                </TableCell>
                <TableCell className="align-top">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${database.name}`} onClick={() => openDialog(database)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Remove ${database.name}`} onClick={() => setRemoving(database)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <DatabaseDialog
        open={dialogOpen}
        database={editing}
        existingNames={databases.map((database) => database.name)}
        onOpenChange={setDialogOpen}
        onSubmit={onSave}
      />

      <AlertDialog open={Boolean(removing)} onOpenChange={(open) => { if (!open) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It will no longer be offered as an option. Articles keep their saved database name.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) void onDelete(removing.id); setRemoving(null); }}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DatabasesTab;
