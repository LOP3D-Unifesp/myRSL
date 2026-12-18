import { useState } from "react";
import DecisionForm, { type DecisionValues } from "@/components/screening/DecisionForm";
import { Button } from "@/components/ui/button";
import { DECISION_LABELS, type ConsensusRow, type DualDecision } from "@/lib/dual-screening";
import type { ProtocolCriterion } from "@/lib/protocol";

type Props = {
  saved?: ConsensusRow;
  criteria: ProtocolCriterion[];
  onSave: (values: DecisionValues) => Promise<boolean>;
};

// What was agreed after comparing the two votes. The votes themselves are never changed.
const CalibrationConsensus = ({ saved, criteria, onSave }: Props) => {
  const [editing, setEditing] = useState(false);

  return (
    <div className="mt-2 space-y-2">
      {saved ? (
        <p>
          <span className="font-semibold">Consensus:</span> {DECISION_LABELS[saved.decision as DualDecision]}
          {saved.criterion_code ? ` · ${saved.criterion_code}` : ""}
          {saved.note ? ` — ${saved.note}` : ""}
        </p>
      ) : null}
      {editing ? (
        <>
          <DecisionForm
            fullText={false}
            criteria={criteria}
            initial={saved ? { decision: saved.decision as DualDecision, criterionCode: saved.criterion_code, note: saved.note } : undefined}
            submitLabel="Save consensus"
            onSubmit={async (values) => {
              if (await onSave(values)) setEditing(false);
            }}
          />
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
        </>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          {saved ? "Edit consensus" : "Add consensus"}
        </Button>
      )}
    </div>
  );
};

export default CalibrationConsensus;
