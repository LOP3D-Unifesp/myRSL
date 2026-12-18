import { useCallback, useEffect, useState } from "react";
import QaAssessmentPanel from "@/components/article/QaAssessmentPanel";
import { QaConsensusPanel } from "@/components/article/QaConsensusPanel";
import StageSteps from "@/components/screening/StageSteps";
import { useQaQuestions } from "@/hooks/useProtocolData";
import type { Article } from "@/lib/articles";

type Props = {
  article: Article;
  finished: boolean;
  onToggleFinished: () => void;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

type QaStep = "mine" | "consensus";

// Quality assessment in two steps. Both stay mounted so nothing typed is lost when switching.
export function QaPanel({ article, finished, onToggleFinished, onSaved, onDirtyChange }: Props) {
  const questions = useQaQuestions();
  const [step, setStep] = useState<QaStep>("mine");
  const [mineDirty, setMineDirty] = useState(false);
  const [finalDirty, setFinalDirty] = useState(false);
  useEffect(() => onDirtyChange(mineDirty || finalDirty), [mineDirty, finalDirty, onDirtyChange]);
  const handleMine = useCallback((dirty: boolean) => setMineDirty(dirty), []);
  const handleFinal = useCallback((dirty: boolean) => setFinalDirty(dirty), []);

  return (
    <div className="space-y-4">
      <StageSteps<QaStep>
        label="Appraisal steps"
        current={step}
        onChange={setStep}
        steps={[
          { stage: "mine", label: "My assessment", detail: finished ? "Finished" : "On your own" },
          { stage: "consensus", label: "Consensus", detail: "Both reviewers" },
        ]}
      />
      <div hidden={step !== "mine"}>
        <QaAssessmentPanel
          articleId={article.id}
          questions={questions}
          finished={finished}
          onToggleFinished={onToggleFinished}
          onDirtyChange={handleMine}
        />
      </div>
      <div hidden={step !== "consensus"}>
        <QaConsensusPanel article={article} questions={questions} onSaved={onSaved} onDirtyChange={handleFinal} />
      </div>
    </div>
  );
}
