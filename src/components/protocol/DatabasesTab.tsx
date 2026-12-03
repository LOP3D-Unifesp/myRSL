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
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/article/StatusBadge";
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

const STATUS_PARTS: Array<{ key: "unclassified" | "accepted" | "rejected" | "duplicate"; label: string; tone: "pending" | "accepted" | "rejected" | "draft" }> = [
  { key: "unclassified", label: "pending", tone: "pending" },
  { key: "accepted", label: "accepted", tone: "accepted" },
  { key: "rejected", label: "rejected", tone: "rejected" },
  { key: "duplicate", label: "duplicate", tone: "draft" },
];

const Stat = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="min-w-24">
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="text-2xl font-semibold leading-tight">{value}</p>
    {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
  </div>
);

const ImportedStatuses = ({ counts }: { counts?: SourceCounts }) => {
  if (!counts) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {STATUS_PARTS.filter((part) => counts[part.key] > 0).map((part) => (
        <StatusBadge key={part.key} tone={part.tone}>{`${counts[part.key]} ${part.label}`}</StatusBadge>
      ))}
    </div>
  );
};

type FileBadgeProps = { databaseId: string; onClick: () => void };

const FileBadge = ({ databaseId, onClick }: FileBadgeProps) => {
  const { data: files = [] } = useProtocolDatabaseFiles(databaseId);
  if (files.length === 0) return null;
  return (
    <Badge variant="secondary" className="cursor-pointer" onClick={onClick}>
      {files.length} {files.length === 1 ? "file" : "files"}
    </Badge>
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
        <div className="space-y-3" role="list">
          {databases.map((database) => {
            const counts = sourceCounts?.get(database.name);
            return (
              <Card key={database.id} role="listitem" className="border-border/70 bg-card/80 shadow-sm transition-shadow hover:shadow-md">
                <CardContent className="space-y-4 py-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="text-lg font-semibold">
                        {database.url ? (
                          <a href={database.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                            {database.name}
                          </a>
                        ) : (
                          database.name
                        )}
                      </h3>
                      <FileBadge databaseId={database.id} onClick={() => openDialog(database)} />
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${database.name}`} onClick={() => openDialog(database)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Remove ${database.name}`} onClick={() => setRemoving(database)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
                    <Stat label="Results" value={database.results_count?.toLocaleString() ?? "-"} hint="found in the search" />
                    <Stat label="Imported" value={(counts?.total ?? 0).toLocaleString()} hint="in screening" />
                    <div className="min-w-24">
                      <p className="text-sm text-muted-foreground">Search date</p>
                      <p className="text-base font-medium">{database.searched_at ?? "-"}</p>
                    </div>
                    <div className="min-w-24">
                      <p className="text-sm text-muted-foreground">Search field</p>
                      <p className="text-base font-medium">
                        {database.search_field || "-"}
                        {database.language_filtered ? <span className="ml-1 text-xs text-muted-foreground">(language filter)</span> : null}
                      </p>
                    </div>
                  </div>

                  <ImportedStatuses counts={counts} />

                  {database.search_string ? (
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Search string</p>
                      <p className="line-clamp-3 rounded-md border border-border/60 bg-muted/30 px-3 py-2 font-mono text-xs leading-relaxed" title={database.search_string}>
                        {database.search_string}
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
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
