import { useEffect, useState } from "react";
import FileDropZone from "@/components/FileDropZone";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { describePromptFile, PROMPT_STAGE_LABELS, type PromptInput, type PromptStage, type ReviewPrompt } from "@/lib/prompts";

type Props = {
  open: boolean;
  prompt: ReviewPrompt | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: PromptInput, id?: string) => Promise<boolean>;
};

const PromptDialog = ({ open, prompt, onOpenChange, onSubmit }: Props) => {
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [stage, setStage] = useState<PromptStage>("other");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(prompt?.name ?? "");
    setVersion(prompt?.version ?? "");
    setStage((prompt?.stage as PromptStage | undefined) ?? "other");
    setContent(prompt?.content ?? "");
  }, [open, prompt]);

  const loadFile = async (file: File) => {
    const text = await file.text();
    const header = describePromptFile(text, file.name);
    setContent(text);
    setName(header.name);
    setVersion(header.version ?? "");
    setStage(header.stage);
  };

  const submit = async () => {
    setSaving(true);
    const saved = await onSubmit({ name: name.trim(), version: version.trim() || null, stage, content }, prompt?.id);
    setSaving(false);
    if (saved) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{prompt ? "Edit prompt" : "Add prompt"}</DialogTitle>
          <DialogDescription>Choose a .md file to fill the fields, or paste the text.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FileDropZone accept=".md,.txt" inputLabel="Prompt file" onFile={(file) => void loadFile(file)}>
            Choose file
          </FileDropZone>
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem_12rem]">
            <div className="space-y-1.5">
              <Label htmlFor="prompt-name">Name</Label>
              <Input id="prompt-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prompt-version">Version</Label>
              <Input id="prompt-version" value={version} onChange={(e) => setVersion(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Stage</Label>
              <Select value={stage} onValueChange={(value) => setStage(value as PromptStage)}>
                <SelectTrigger aria-label="Stage"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PROMPT_STAGE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prompt-content">Prompt</Label>
            <Textarea id="prompt-content" rows={14} className="font-mono text-sm" value={content} onChange={(e) => setContent(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!name.trim() || !content.trim() || saving}>{saving ? "Saving..." : "Save prompt"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PromptDialog;
