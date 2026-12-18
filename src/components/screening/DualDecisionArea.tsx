import DecisionForm, { type DecisionValues } from "@/components/screening/DecisionForm";
import { describeDecision, type DecisionRow, type DualDecision, type PediatricLevel } from "@/lib/dual-screening";
import type { ProtocolCriterion } from "@/lib/protocol";

type Props = {
  fullText: boolean;
  // Decisions of this record and stage that I am allowed to see.
  decisions: DecisionRow[];
  criteria: ProtocolCriterion[];
  userId: string;
  canScreen: boolean;
  onDecide: (values: DecisionValues, existingId?: string) => Promise<void>;
  // Present when the record is in conflict and I may settle it.
  onResolve?: (values: DecisionValues) => Promise<void>;
};

const DualDecisionArea = ({ fullText, decisions, criteria, userId, canScreen, onDecide, onResolve }: Props) => {
  const rows = [...decisions].sort((a, b) => a.reviewer_slot - b.reviewer_slot);
  const mine = rows.find((row) => row.reviewer_id === userId);

  if (rows.length >= 2) {
    return (
      <div className="space-y-3 border-t pt-3">
        <ul className="space-y-1 text-base">
          {rows.map((row) => (
            <li key={row.id}>
              <span className="font-medium">Reviewer {row.reviewer_slot}:</span> {describeDecision(row)}
              {row.note ? <span className="text-muted-foreground"> — {row.note}</span> : null}
            </li>
          ))}
        </ul>
        {onResolve ? <DecisionForm fullText criteria={criteria} submitLabel="Record final decision" onSubmit={onResolve} /> : null}
      </div>
    );
  }

  if (!canScreen) {
    return <p className="border-t pt-3 text-base text-muted-foreground">Waiting for Reviewer 1 and Reviewer 2.</p>;
  }

  return (
    <DecisionForm
      key={mine?.updated_at ?? "new"}
      fullText={fullText}
      criteria={criteria}
      initial={mine ? {
        decision: mine.decision as DualDecision,
        criterionCode: mine.criterion_code,
        pediatricLevel: mine.pediatric_level as PediatricLevel | null,
        note: mine.note,
      } : undefined}
      submitLabel={mine ? "Change decision" : "Save decision"}
      onSubmit={(values) => onDecide(values, mine?.id)}
    />
  );
};

export default DualDecisionArea;
