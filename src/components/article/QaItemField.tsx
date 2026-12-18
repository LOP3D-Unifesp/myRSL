import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { QA_ANSWERS } from "@/lib/qa-questions";

type Props = {
  id: string;
  label: string;
  description: string;
  answer: string | null;
  note: string;
  onAnswerChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  children?: React.ReactNode;
};

// One checklist item: the answer plus the evidence for it, or the reason it does not apply.
export function QaItemField({ id, label, description, answer, note, onAnswerChange, onNoteChange, children }: Props) {
  const [opened, setOpened] = useState(false);
  const notApplicable = answer === "N/A";
  const showNote = notApplicable || opened || Boolean(note);
  const noteLabel = notApplicable ? "Why it does not apply (required)" : "Evidence (text or page)";
  return (
    <div className="space-y-2 rounded-md border border-border/60 bg-background/40 p-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
      <RadioGroup value={answer ?? ""} onValueChange={onAnswerChange} className="flex flex-wrap gap-3">
        {QA_ANSWERS.map((option) => (
          <label key={option} className="flex items-center gap-2 text-sm">
            <RadioGroupItem value={option} id={`${id}-${option}`} />
            <span>{option}</span>
          </label>
        ))}
      </RadioGroup>
      {showNote ? (
        <div className="space-y-1">
          <Label htmlFor={`${id}-note`} className="text-xs text-muted-foreground">{noteLabel}</Label>
          <Textarea id={`${id}-note`} rows={2} maxLength={2000} className="max-h-60 [field-sizing:content]" value={note} onChange={(event) => onNoteChange(event.target.value)} />
        </div>
      ) : (
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setOpened(true)}>Add evidence</Button>
      )}
    </div>
  );
}
