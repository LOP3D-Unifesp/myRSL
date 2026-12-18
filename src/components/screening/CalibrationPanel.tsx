import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import CalibrationConsensus from "@/components/screening/CalibrationConsensus";
import type { DecisionValues } from "@/components/screening/DecisionForm";
import { calibrationResults, describeDecision, type Agreement, type ConsensusRow, type DecisionRow } from "@/lib/dual-screening";
import type { ProtocolCriterion } from "@/lib/protocol";
import type { ScreeningRecord } from "@/lib/screening";

const agreementText = (value: Agreement) =>
  value.percent == null
    ? "no completed pairs yet"
    : `${value.percent.toFixed(0)}% agreement (${value.agreed} of ${value.pairs}), kappa ${value.kappa == null ? "not estimable" : value.kappa.toFixed(2)}`;

// Protocol: at least 75% exact agreement across include, uncertain and exclude (19 of 25).
const REQUIRED_AGREEMENT = 0.75;

type Props = {
  records: ScreeningRecord[];
  decisions: DecisionRow[];
  consensus: ConsensusRow[];
  criteria: ProtocolCriterion[];
  onSaveConsensus: (recordId: string, values: DecisionValues) => Promise<boolean>;
  onDraw: (size: number) => Promise<void>;
  onDiscard: () => Promise<void>;
  // Extra copies not yet marked; the sample should only be drawn without them.
  extraCopies: number;
};

const CalibrationPanel = ({ records, decisions, consensus, criteria, onSaveConsensus, onDraw, onDiscard, extraCopies }: Props) => {
  const [size, setSize] = useState("25");
  const [drawing, setDrawing] = useState(false);
  const results = calibrationResults(records, decisions);

  const draw = async () => {
    setDrawing(true);
    try {
      await onDraw(Number(size));
    } finally {
      setDrawing(false);
    }
  };

  return (
    <div className="space-y-3">
      {extraCopies > 0 ? (
        <p role="alert" className="text-base font-medium">
          Remove duplicates first (step 1): {extraCopies} extra {extraCopies === 1 ? "copy is" : "copies are"} still in the list.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Input type="number" min={1} className="w-24" aria-label="Sample size" value={size} onChange={(e) => setSize(e.target.value)} />
        <Button variant="outline" onClick={draw} disabled={drawing || extraCopies > 0 || !(Number(size) >= 1)}>
          {results.length === 0 ? "Draw sample" : "Draw another sample"}
        </Button>
        {results.length > 0 ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost">Discard calibration</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This resets the whole calibration: every sample the calibration votes of both reviewers and the agreed answers are erased.
                  Abstract and full-text decisions are not affected.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={onDiscard}>Yes, reset calibration</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>

      {results.map((result) => (
        <Card key={result.batch}>
          <CardContent className="space-y-2 py-4 text-base">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">Sample {result.batch} · {result.size} records</p>
              {result.threeWay.pairs < result.size ? null : result.threeWay.agreed >= Math.ceil(result.size * REQUIRED_AGREEMENT) ? (
                <Badge>Passed</Badge>
              ) : (
                <Badge variant="destructive">Below 75%: draw another sample</Badge>
              )}
            </div>
            <p className="font-medium">
              Include / uncertain / exclude: {agreementText(result.threeWay)}. At least {Math.ceil(result.size * REQUIRED_AGREEMENT)} of {result.size} needed.
            </p>
            <p className="text-muted-foreground">Complementary, exclude or keep: {agreementText(result.excludeOrKeep)}</p>
            {result.disagreements.length > 0 ? (
              <details>
                <summary className="cursor-pointer font-medium">Disagreements ({result.disagreements.length})</summary>
                <ul className="mt-2 space-y-2">
                  {result.disagreements.map(({ record, first, second }) => (
                    <li key={record.id} className="rounded-md border p-2">
                      <p className="font-medium">{record.title ?? "(no title)"}</p>
                      <p>Reviewer 1: {describeDecision(first)}{first.note ? ` — ${first.note}` : ""}</p>
                      <p>Reviewer 2: {describeDecision(second)}{second.note ? ` — ${second.note}` : ""}</p>
                      <CalibrationConsensus
                        saved={consensus.find((row) => row.record_id === record.id)}
                        criteria={criteria}
                        onSave={(values) => onSaveConsensus(record.id, values)}
                      />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default CalibrationPanel;
