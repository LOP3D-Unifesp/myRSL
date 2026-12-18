import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { QaItemField } from "@/components/article/QaItemField";
import { useReviewMembers, memberDisplayName } from "@/hooks/useReviewMemberNames";
import { useAuthUserId } from "@/contexts/auth-user-id";
import { updateArticle, type Article } from "@/lib/articles";
import { answersOf, compareAnswers, fetchQaAssessments, type QaAnswers, type ReviewerSlot } from "@/lib/qa-assessments";
import { calculateQAScore, formatQAScore, missingNaReason, qaNotesOf, type QAKey, type QaNotes } from "@/lib/qa-questions";
import type { QaQuestionView } from "@/hooks/useProtocolData";

type Props = {
  article: Article;
  questions: QaQuestionView[];
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

type Draft = { answers: QaAnswers; notes: QaNotes };

// The agreed answers: only the items the reviewers differ on need a decision.
export function QaConsensusPanel({ article, questions, onSaved, onDirtyChange }: Props) {
  const userId = useAuthUserId();
  const members = useReviewMembers();
  const { data: rows } = useQuery({
    queryKey: ["qa-assessments", article.id] as const,
    queryFn: () => fetchQaAssessments(article.id),
    enabled: Boolean(userId),
  });

  const { first, second } = useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    const pick = (slot: ReviewerSlot) => {
      const row = list.find((item) => item.reviewer_slot === slot);
      return row ? { answers: answersOf(row as unknown as Partial<Record<QAKey, string | null>>), notes: qaNotesOf(row.qa_notes) } : null;
    };
    return { first: pick(1), second: pick(2) };
  }, [rows]);

  const saved = useMemo<Draft>(
    () => ({ answers: answersOf(article as unknown as Partial<Record<QAKey, string | null>>), notes: qaNotesOf(article.qa_notes) }),
    [article],
  );
  const [draft, setDraft] = useState<Draft>(saved);
  const [touched, setTouched] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [saving, setSaving] = useState(false);

  // Items both answered the same way are filled in for the reviewers.
  useEffect(() => {
    const answers = { ...saved.answers };
    const notes = { ...saved.notes };
    for (const key of Object.keys(answers) as QAKey[]) {
      const agreed = first?.answers[key];
      if (answers[key] || !agreed || agreed !== second?.answers[key]) continue;
      answers[key] = agreed;
      notes[key] = notes[key] || first?.notes[key] || second?.notes[key] || "";
    }
    setDraft({ answers, notes });
    setTouched(false);
  }, [saved, first, second]);

  useEffect(() => onDirtyChange(touched), [touched, onDirtyChange]);

  if (!first || !second) {
    return <p className="text-sm text-muted-foreground">This step opens when both reviewers have finished their own assessment.</p>;
  }

  const { differing } = compareAnswers(first.answers, second.answers);
  const open = questions.filter((question) => {
    const a = first.answers[question.key];
    return !a || a !== second.answers[question.key];
  });
  const shown = showAll ? questions : open;
  const needsReason = missingNaReason(draft.answers, draft.notes);
  const changed = questions.some(
    ({ key }) => draft.answers[key] !== saved.answers[key] || (draft.notes[key] ?? "") !== (saved.notes[key] ?? ""),
  );

  const nameOf = (slot: ReviewerSlot) => {
    const member = members.find((item) => item.reviewer_slot === slot);
    return member ? memberDisplayName(member) : `Reviewer ${slot}`;
  };

  const set = (key: QAKey, answer: string | null, note: string) => {
    setTouched(true);
    setDraft((previous) => ({ answers: { ...previous.answers, [key]: answer }, notes: { ...previous.notes, [key]: note } }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateArticle(article.id, {
        ...draft.answers,
        qa_notes: draft.notes as Record<string, string>,
        qa_score: calculateQAScore(draft.answers),
      });
      setTouched(false);
      onSaved();
      toast.success("Consensus saved.");
    } catch {
      toast.error("Failed to save the consensus.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">
        {differing.length === 0 ? "No disagreements." : `${differing.length} ${differing.length === 1 ? "disagreement" : "disagreements"} to decide.`}
      </p>
      <p className="text-sm text-muted-foreground" data-testid="qa-score-row">
        {nameOf(1)}: {formatQAScore(calculateQAScore(first.answers))} · {nameOf(2)}: {formatQAScore(calculateQAScore(second.answers))} · Final: {formatQAScore(calculateQAScore(draft.answers))}
      </p>
      <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setShowAll((value) => !value)}>
        {showAll ? "Show only what needs a decision" : "Show all items"}
      </Button>

      {shown.map((question) => (
        <QaItemField
          key={question.key}
          id={`final-${question.key}`}
          label={question.label}
          description={question.description}
          answer={draft.answers[question.key]}
          note={draft.notes[question.key] ?? ""}
          onAnswerChange={(value) => set(question.key, value, draft.notes[question.key] ?? "")}
          onNoteChange={(value) => set(question.key, draft.answers[question.key], value)}
        >
          <ul className="space-y-1 rounded-md bg-muted/50 p-2 text-sm">
            {([1, 2] as const).map((slot) => {
              const reviewer = slot === 1 ? first : second;
              const answer = reviewer.answers[question.key];
              const note = reviewer.notes[question.key] ?? "";
              return (
                <li key={slot} className="flex items-start justify-between gap-2">
                  <span>
                    <span className="font-medium">{nameOf(slot)}:</span> {answer ?? "-"}
                    {note ? <span className="text-muted-foreground"> · {note}</span> : null}
                  </span>
                  {answer ? (
                    <Button type="button" variant="link" size="sm" className="h-auto p-0" aria-label={`Use the answer of reviewer ${slot}`} onClick={() => set(question.key, answer, note)}>
                      Use
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </QaItemField>
      ))}

      {needsReason ? <p className="text-sm text-destructive">Write the reason for every N/A item before saving.</p> : null}
      <div className="flex justify-end">
        <Button size="sm" onClick={save} disabled={!changed || needsReason || saving}>{saving ? "Saving..." : "Save consensus"}</Button>
      </div>
    </div>
  );
}
