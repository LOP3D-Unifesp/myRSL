import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import CopyButton from "@/components/CopyButton";
import PromptDialog from "@/components/protocol/PromptDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCurrentReview } from "@/contexts/current-review";
import {
  deletePrompt, fetchPrompts, PROMPT_STAGE_LABELS, promptKeys, savePrompt, systemPromptOf,
  type PromptInput, type PromptStage, type ReviewPrompt,
} from "@/lib/prompts";

const PromptsTab = () => {
  const { review } = useCurrentReview();
  const queryClient = useQueryClient();
  const { data: prompts = [] } = useQuery({ queryKey: promptKeys.all(review?.id), queryFn: fetchPrompts });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ReviewPrompt | null>(null);

  const openDialog = (prompt: ReviewPrompt | null) => {
    setEditing(prompt);
    setDialogOpen(true);
  };

  const change = async (action: () => Promise<void>, done: string, failed: string) => {
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: promptKeys.all(review?.id) });
      toast.success(done);
      return true;
    } catch {
      toast.error(failed);
      return false;
    }
  };

  const save = (input: PromptInput, id?: string) => change(() => savePrompt(input, id), "Prompt saved.", "Could not save the prompt.");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">AI prompts used in this review. Paste "Copy system prompt" as the system prompt of the AI tool.</p>
        <Button onClick={() => openDialog(null)}><Plus className="mr-1 h-4 w-4" />Add prompt</Button>
      </div>

      {prompts.length === 0 ? (
        <p className="rounded-md border border-dashed px-4 py-10 text-center text-muted-foreground">No prompts yet</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {prompts.map((prompt) => (
            <li key={prompt.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium">{prompt.name}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  <Badge variant="secondary">{PROMPT_STAGE_LABELS[prompt.stage as PromptStage]}</Badge>
                  {prompt.version ? <Badge variant="outline">{prompt.version}</Badge> : null}
                </div>
              </div>
              <CopyButton label="Copy system prompt" getText={() => systemPromptOf(prompt.content)} />
              <Button variant="ghost" size="icon" aria-label={`Edit ${prompt.name}`} onClick={() => openDialog(prompt)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <ConfirmDeleteDialog
                title={`Delete ${prompt.name}?`}
                description="This removes the prompt from the review. This cannot be undone."
                onConfirm={() => void change(() => deletePrompt(prompt.id), "Prompt deleted.", "Could not delete the prompt.")}
              >
                <Button variant="ghost" size="icon" aria-label={`Delete ${prompt.name}`}><Trash2 className="h-4 w-4" /></Button>
              </ConfirmDeleteDialog>
            </li>
          ))}
        </ul>
      )}

      <PromptDialog open={dialogOpen} prompt={editing} onOpenChange={setDialogOpen} onSubmit={save} />
    </div>
  );
};

export default PromptsTab;
