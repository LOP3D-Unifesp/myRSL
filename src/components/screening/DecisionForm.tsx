import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DECISION_LABELS, type DualDecision, type PediatricLevel } from "@/lib/dual-screening";
import type { ProtocolCriterion } from "@/lib/protocol";

export type DecisionValues = {
  decision: DualDecision;
  criterionCode: string | null;
  pediatricLevel: PediatricLevel | null;
  note: string | null;
};

type Props = {
  // Full text asks for the exclusion reason or the pediatric level, and has no "uncertain".
  fullText: boolean;
  criteria: ProtocolCriterion[];
  initial?: Partial<DecisionValues>;
  submitLabel: string;
  onSubmit: (values: DecisionValues) => Promise<void>;
};

const NO_CRITERION = "__none__";

const DecisionForm = ({ fullText, criteria, initial, submitLabel, onSubmit }: Props) => {
  const [decision, setDecision] = useState<DualDecision | null>(initial?.decision ?? null);
  const [code, setCode] = useState(initial?.criterionCode ?? "");
  const [level, setLevel] = useState<PediatricLevel | "">(initial?.pediatricLevel ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [saving, setSaving] = useState(false);

  const options: DualDecision[] = fullText ? ["include", "exclude"] : ["include", "uncertain", "exclude"];
  // Only exclusions cite a criterion (inclusion criteria must all be met), and only full text requires it.
  const excluding = decision === "exclude";
  const needsCode = fullText && excluding;
  const criterionLabel = needsCode ? "Exclusion criterion" : "Exclusion criterion (optional)";
  const needsLevel = fullText && decision === "include";
  const hasCode = code !== "" && code !== NO_CRITERION;
  const complete = decision != null && (!needsCode || hasCode) && (!needsLevel || level !== "");

  const submit = async () => {
    if (!decision) return;
    setSaving(true);
    try {
      await onSubmit({
        decision,
        criterionCode: excluding && hasCode ? code : null,
        pediatricLevel: needsLevel && level ? level : null,
        note: note.trim() || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 border-t pt-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Decision">
        {options.map((option) => (
          <Button key={option} type="button" variant={decision === option ? "default" : "outline"} aria-pressed={decision === option} onClick={() => { setDecision(option); setCode(""); }}>
            {DECISION_LABELS[option]}
          </Button>
        ))}
      </div>

      {excluding ? (
        <div className="space-y-1.5">
          <span className="px-1 text-base font-medium text-muted-foreground">{criterionLabel}</span>
          {needsCode ? (
            <p className="px-1 text-base text-muted-foreground">
              Check first whether the full text is available. Then record only the first reason that applies.
            </p>
          ) : null}
          <Select value={code} onValueChange={setCode}>
            <SelectTrigger aria-label={criterionLabel} className="h-auto min-h-10 whitespace-normal py-2 text-left leading-snug [&>span]:line-clamp-none">
              <SelectValue placeholder="Select a criterion" />
            </SelectTrigger>
            <SelectContent className="max-w-[var(--radix-select-trigger-width)]">
              {needsCode ? null : <SelectItem value={NO_CRITERION}>Not specified</SelectItem>}
              {criteria.filter((item) => item.kind === "exclusion").map((item) => (
                <SelectItem key={item.code} value={item.code} className="items-start whitespace-normal py-2 leading-snug">
                  <span className="font-semibold">{item.code}</span> - {item.text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {needsLevel ? (
        <Select value={level} onValueChange={(value) => setLevel(value as PediatricLevel)}>
          <SelectTrigger aria-label="Pediatric relevance level"><SelectValue placeholder="Pediatric relevance level" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="L1">L1 - includes pediatric participants</SelectItem>
            <SelectItem value="L2">L2 - designed for children, not yet tested with them</SelectItem>
          </SelectContent>
        </Select>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Textarea rows={1} className="min-h-10 max-h-60 flex-1 [field-sizing:content]" placeholder="Note (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button onClick={submit} disabled={!complete || saving}>{saving ? "Saving..." : submitLabel}</Button>
      </div>
    </div>
  );
};

export default DecisionForm;
