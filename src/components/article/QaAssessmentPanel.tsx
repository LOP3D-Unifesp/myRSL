import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MarkStepButton } from "@/components/article/MarkStepButton";
import { QaItemField } from "@/components/article/QaItemField";
import { useMyReviewerRole } from "@/hooks/useReviewMemberNames";
import { useAuthUserId } from "@/contexts/auth-user-id";
import { answersOf, fetchQaAssessments, saveQaAssessment, type QaAnswers, type ReviewerSlot } from "@/lib/qa-assessments";
import { calculateQAScore, formatQAScore, missingNaReason, qaNotesOf, type QAKey, type QaNotes } from "@/lib/qa-questions";
import type { QaQuestionView } from "@/hooks/useProtocolData";

type Props = {
  articleId: string;
  questions: QaQuestionView[];
  finished: boolean;
  onToggleFinished: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

// The current reviewer's own, independent assessment.
const QaAssessmentPanel = ({ articleId, questions, finished, onToggleFinished, onDirtyChange }: Props) => {
  const userId = useAuthUserId();
  const queryClient = useQueryClient();
  const { slot, isOwner } = useMyReviewerRole();
  const queryKey = ["qa-assessments", articleId] as const;

  const { data: rows } = useQuery({ queryKey, queryFn: () => fetchQaAssessments(articleId), enabled: Boolean(userId) });

  const saved = useMemo(() => {
    const row = (Array.isArray(rows) ? rows : []).find((item) => item.reviewer_slot === slot);
    return {
      answers: answersOf(row as unknown as Partial<Record<QAKey, string | null>> | undefined),
      notes: qaNotesOf(row?.qa_notes),
    };
  }, [rows, slot]);

  const [mine, setMine] = useState<QaAnswers>(() => answersOf(null));
  const [notes, setNotes] = useState<QaNotes>({});

  useEffect(() => {
    setMine(saved.answers);
    setNotes(saved.notes);
  }, [saved]);

  const dirty = questions.some(
    (question) => mine[question.key] !== saved.answers[question.key] || (notes[question.key] ?? "") !== (saved.notes[question.key] ?? ""),
  );
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const needsReason = missingNaReason(mine, notes);
  const answered = questions.filter((question) => mine[question.key]).length;

  const saveMutation = useMutation({
    mutationFn: () => saveQaAssessment(articleId, slot as ReviewerSlot, mine, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast.success("Your assessment was saved.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save your assessment."),
  });

  if (!slot) {
    return (
      <p className="text-sm text-muted-foreground">
        {isOwner
          ? "You are not assigned as Reviewer 1 or 2. Assign yourself in Protocol > Team to fill your own assessment."
          : "Ask the owner to assign you as Reviewer 1 or 2 in Protocol > Team to fill your own assessment."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Your assessment (Reviewer {slot})</h4>
        <Badge variant="outline">{answered}/{questions.length} answered · {formatQAScore(calculateQAScore(mine))}</Badge>
      </div>
      <p className="text-sm text-muted-foreground">Answer on your own, save, then finish. The other reviewer's answers appear only after you finish.</p>

      {questions.map((question) => (
        <QaItemField
          key={question.key}
          id={`mine-${question.key}`}
          label={question.label}
          description={question.description}
          answer={mine[question.key]}
          note={notes[question.key] ?? ""}
          onAnswerChange={(value) => setMine((previous) => ({ ...previous, [question.key]: value }))}
          onNoteChange={(value) => setNotes((previous) => ({ ...previous, [question.key]: value }))}
        />
      ))}

      {needsReason ? <p className="text-sm text-destructive">Write the reason for every N/A item before saving.</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => saveMutation.mutate()} disabled={!dirty || needsReason || saveMutation.isPending}>
          {saveMutation.isPending ? "Saving..." : "Save my assessment"}
        </Button>
        <MarkStepButton
          done={finished}
          label="Finish my assessment"
          doneLabel="Finished"
          disabled={!finished && (dirty || answered < questions.length)}
          onToggle={onToggleFinished}
        />
      </div>
    </div>
  );
};

export default QaAssessmentPanel;
