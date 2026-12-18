import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import CalibrationPanel from "@/components/screening/CalibrationPanel";
import type { DecisionValues } from "@/components/screening/DecisionForm";
import DualBulkBar, { type BulkAction } from "@/components/screening/DualBulkBar";
import DualDecisionArea from "@/components/screening/DualDecisionArea";
import DualFlow from "@/components/screening/DualFlow";
import RetrievalPanel from "@/components/screening/RetrievalPanel";
import StageSteps, { type Step } from "@/components/screening/StageSteps";
import { StatusBadge } from "@/components/article/StatusBadge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuthUserId } from "@/contexts/auth-user-id";
import { useCurrentReview } from "@/contexts/current-review";
import { articleKeys, protocolKeys, screeningKeys } from "@/lib/article-query-keys";
import {
  DECISION_LABELS,
  discardCalibrationSamples,
  drawCalibrationSample,
  fetchDecisionLog,
  fetchDecisions,
  fetchResolutions,
  fetchConsensus,
  saveConsensus,
  queueState,
  recordsForStage,
  saveDualDecision,
  saveResolution,
  stageStatus,
  type DecisionRow,
  type DualDecision,
  type ScreeningStage,
  type StageStatus,
} from "@/lib/dual-screening";
import { fetchProtocolCriteria } from "@/lib/protocol";
import { fetchReviewMembers } from "@/lib/reviews";
import { updateRetrieval, uploadRecordPdf } from "@/lib/record-retrieval";
import { fetchScreeningRecords, saveBulkScreeningDecision, type ScreeningRecord } from "@/lib/screening";
import { downloadAuditTrail } from "@/lib/screening-audit-export";
import CopyButton from "@/components/CopyButton";
import { buildAiMessage } from "@/lib/prompts";
import { countExtraCopies, findKeptCopy } from "@/lib/screening-duplicates";
import Screening, { type BulkSelection, type ScreeningDualMode } from "@/pages/Screening";

const STATUS_LABELS: Record<StageStatus, string> = {
  accepted: "Accepted",
  uncertain: "Uncertain",
  rejected: "Rejected",
  duplicate: "Duplicate",
  unclassified: "Unclassified",
  waiting: "Waiting for reviewer",
  conflict: "Conflict",
};

const STATUS_TONES = {
  accepted: "accepted",
  uncertain: "pending",
  rejected: "rejected",
  duplicate: "rejected",
  unclassified: "pending",
  waiting: "draft",
  conflict: "rejected",
} as const;

// Duplicates only exist before full text, and title/abstract has no conflicts.
// Removing duplicates comes before the screening stages.
type StepKey = "duplicates" | ScreeningStage;

const STAGE_STATUSES: Record<StepKey, StageStatus[]> = {
  duplicates: ["duplicate", "unclassified"],
  calibration: ["accepted", "uncertain", "rejected", "unclassified", "waiting", "conflict"],
  title_abstract: ["accepted", "uncertain", "rejected", "duplicate", "unclassified", "waiting"],
  full_text: ["accepted", "rejected", "unclassified", "waiting", "conflict"],
};

const STEP_INTROS: Record<StepKey, { title: string; text: string }> = {
  duplicates: {
    title: "Duplicates",
    text: "The same paper can come from more than one database. Keep one copy of each and mark the others as duplicate before anyone screens. Nothing is deleted.",
  },
  calibration: {
    title: "Calibration",
    text: "Both reviewers decide on the same random sample, then compare and agree on how to read the criteria. These decisions do not include or exclude anything.",
  },
  title_abstract: {
    title: "Abstracts",
    text: "Read the title and abstract. Each reviewer decides without seeing the other. A record is excluded only when both exclude it; all others go to full text.",
  },
  full_text: {
    title: "Full text",
    text: "Each reviewer reads the full paper and includes it (L1 or L2) or excludes it with one criterion. Disagreements become conflicts to be resolved.",
  },
};

// Database errors are plain objects with a message.
const errorMessage = (error: unknown, fallback: string) => (error as { message?: string })?.message || fallback;

// Adds the two independent reviewers on top of the screening page.
const DualScreening = () => {
  const userId = useAuthUserId();
  const { review } = useCurrentReview();
  const queryClient = useQueryClient();
  // The last step is remembered in this browser, so the page reopens where I left it.
  const stepKey = `screening-step:${review.id}:${userId}`;
  const [chosen, setChosen] = useState<StepKey | null>(() => {
    const saved = localStorage.getItem(stepKey);
    return saved && saved in STEP_INTROS ? (saved as StepKey) : null;
  });
  const setTab = (step: StepKey) => {
    localStorage.setItem(stepKey, step);
    setChosen(step);
  };
  const enabled = Boolean(userId);

  const { data: records = [] } = useQuery({ queryKey: screeningKeys.records(userId), queryFn: fetchScreeningRecords, enabled });
  const { data: decisions = [] } = useQuery({ queryKey: screeningKeys.decisions(userId), queryFn: fetchDecisions, enabled });
  const { data: resolutions = [] } = useQuery({ queryKey: screeningKeys.resolutions(userId), queryFn: fetchResolutions, enabled });
  const { data: consensus = [] } = useQuery({ queryKey: screeningKeys.consensus(userId), queryFn: fetchConsensus, enabled });
  const { data: criteria = [] } = useQuery({ queryKey: [...protocolKeys.protocol(userId), "criteria"], queryFn: fetchProtocolCriteria, enabled });
  const { data: members = [] } = useQuery({ queryKey: ["review-members", review.id], queryFn: () => fetchReviewMembers(review.id) });

  const me = members.find((member) => member.user_id === userId);
  const slot = me?.reviewer_slot ?? null;

  // Decisions by record and stage.
  const byRecord = useMemo(() => {
    const map = new Map<string, DecisionRow[]>();
    for (const row of decisions) {
      const key = `${row.record_id}:${row.stage}`;
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return map;
  }, [decisions]);

  // Only a record with a copy marked as duplicate is shown as kept.
  const keptIds = useMemo(
    () => new Set(records.filter((record) => record.status === "duplicate").map((record) => findKeptCopy(record, records)?.id)),
    [records],
  );

  // A record with a decision from either screening stage can no longer be marked as duplicate.
  const canMarkDuplicate = (record: ScreeningRecord) => !record.ta_outcome && !byRecord.has(`${record.id}:title_abstract`);
  const extraCopies = countExtraCopies(records.filter(canMarkDuplicate));
  // Opens on the first thing to do, and stays there after the copies are removed.
  if (chosen === null && extraCopies > 0) setTab("duplicates");
  // Calibration comes first until its sample is fully voted, or abstract screening has begun.
  const inSample = records.filter((record) => record.calibration_batch != null && record.status !== "duplicate");
  const calibrationDone = inSample.length > 0 && inSample.every((record) => (byRecord.get(`${record.id}:calibration`)?.length ?? 0) >= 2);
  const abstractsStarted = records.some((record) => record.ta_outcome) || decisions.some((row) => row.stage === "title_abstract");
  const tab: StepKey = chosen ?? (extraCopies > 0 ? "duplicates" : calibrationDone || abstractsStarted ? "title_abstract" : "calibration");

  const refresh = () =>
    Promise.all(
      [screeningKeys.records(userId), screeningKeys.decisions(userId), screeningKeys.resolutions(userId), screeningKeys.consensus(userId), articleKeys.all(userId)].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey })),
    );

  // The other reviewer works in another session, so reload on coming back to this one.
  // "focus" covers two windows side by side, "visibilitychange" covers switching tabs.
  useEffect(() => {
    const reload = () => {
      if (document.visibilityState !== "visible") return;
      for (const queryKey of [screeningKeys.records(userId), screeningKeys.decisions(userId), screeningKeys.resolutions(userId), screeningKeys.consensus(userId)]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    };
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [queryClient, userId]);

  // Runs a change, reloads and reports the database message when it is refused.
  const run = async (action: () => Promise<unknown>, success: string, failure: string) => {
    let done = true;
    try {
      await action();
      toast.success(success);
    } catch (error) {
      done = false;
      toast.error(errorMessage(error, failure));
    }
    await refresh();
    return done;
  };

  const decide = (stage: ScreeningStage, recordId: string, values: DecisionValues, existingId?: string) =>
    saveDualDecision({ recordId, stage, ...values }, { userId: userId!, slot: slot! }, existingId);

  const resolve = async (recordId: string, values: DecisionValues) => {
    await run(
      () => saveResolution(
        {
          recordId,
          decision: values.decision === "include" ? "include" : "exclude",
          criterionCode: values.criterionCode,
          pediatricLevel: values.pediatricLevel,
          method: me?.is_adjudicator ? "adjudication" : "consensus",
          note: values.note,
        },
        userId!,
      ),
      "Conflict resolved.",
      "Could not record the final decision.",
    );
  };

  const setStatus = async (targets: ScreeningRecord[], status: "duplicate" | "unclassified") => {
    await run(
      () => saveBulkScreeningDecision(targets, { status, criterion_code: null }),
      `${targets.length} records updated.`,
      "Could not update the records.",
    );
  };

  const exportAudit = async () => {
    try {
      const log = await fetchDecisionLog();
      downloadAuditTrail({
        records,
        decisions,
        resolutions,
        consensus,
        log,
        memberName: (id) => {
          const member = members.find((item) => item.user_id === id);
          return member?.full_name || member?.email || id || "";
        },
      });
    } catch (error) {
      toast.error(errorMessage(error, "Could not export the audit trail."));
    }
  };

  const bulkActions = (selected: ScreeningRecord[]): BulkAction[] => {
    const actions: BulkAction[] = [];
    // Full text needs a reason or a level for each report, so it is decided one at a time.
    if (slot != null && (tab === "calibration" || tab === "title_abstract")) {
      const open = selected.filter(
        (record) => record.status !== "duplicate" && queueState(record.id, tab, byRecord.get(`${record.id}:${tab}`) ?? [], userId!) !== "done",
      );
      if (open.length > 0) {
        for (const decision of ["include", "uncertain", "exclude"] as DualDecision[]) {
          actions.push({
            label: DECISION_LABELS[decision],
            asksCriterion: decision === "exclude",
            run: async (criterionCode) => { await run(
              async () => {
                for (const record of open) {
                  const mine = byRecord.get(`${record.id}:${tab}`)?.find((row) => row.reviewer_id === userId);
                  await decide(tab, record.id, { decision, criterionCode, pediatricLevel: null, note: null }, mine?.id);
                }
              },
              `${open.length} decisions saved.`,
              "Could not save all the decisions.",
            ); },
          });
        }
      }
    }
    const markable = selected.filter((record) => record.status === "unclassified" && canMarkDuplicate(record));
    if (markable.length > 0) actions.push({ label: "Mark as duplicate", run: () => setStatus(markable, "duplicate") });
    const marked = selected.filter((record) => record.status === "duplicate");
    if (marked.length > 0) actions.push({ label: "Not a duplicate", run: () => setStatus(marked, "unclassified") });
    return actions;
  };

  const statusOf = (record: ScreeningRecord): StageStatus => {
    if (tab === "duplicates") return record.status === "duplicate" ? "duplicate" : "unclassified";
    return stageStatus(record, tab, byRecord.get(`${record.id}:${tab}`) ?? [], userId!);
  };
  const statusLabel = (key: StageStatus) => {
    return tab === "calibration" && key === "conflict" ? "Disagreement" : STATUS_LABELS[key];
  };

  const unique = records.filter((record) => record.status !== "duplicate");
  const sampled = unique.filter((record) => record.calibration_batch != null);
  const advanced = unique.filter((record) => record.ta_outcome === "advance");
  const marked = records.length - unique.length;
  const calibrated = sampled.filter((record) => (byRecord.get(`${record.id}:calibration`)?.length ?? 0) >= 2).length;
  const screened = unique.filter((record) => record.ta_outcome).length;
  const assessed = advanced.filter((record) => record.ft_outcome === "include" || record.ft_outcome === "exclude").length;
  const steps: Step<StepKey>[] = [
    { stage: "duplicates", label: "Duplicates", detail: extraCopies > 0 ? `${extraCopies} to remove` : `${marked} removed` },
    { stage: "calibration", label: "Calibration", detail: `${calibrated} of ${sampled.length} done` },
    { stage: "title_abstract", label: "Abstracts", detail: `${screened} of ${unique.length} done` },
    { stage: "full_text", label: "Full text", detail: `${assessed} of ${advanced.length} done` },
  ];

  const nextStep = steps[steps.findIndex((step) => step.stage === tab) + 1];
  const header = (openDuplicates: () => void) => (
    <>
      <Accordion type="single" collapsible defaultValue="flow">
        <AccordionItem value="flow">
          <AccordionTrigger className="text-base font-semibold">PRISMA-ScR flow</AccordionTrigger>
          <AccordionContent><DualFlow records={records} criteria={criteria} /></AccordionContent>
        </AccordionItem>
      </Accordion>
      <StageSteps steps={steps} current={tab} onChange={setTab} />
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-lg font-semibold">{STEP_INTROS[tab].title}</h2>
              <p className="text-base text-muted-foreground">{STEP_INTROS[tab].text}</p>
            </div>
            {tab === "duplicates" && extraCopies > 0 ? <Button onClick={openDuplicates}>Remove duplicates</Button> : null}
          </div>
          {tab === "duplicates" ? (
            <p className="rounded-lg bg-muted/50 px-4 py-3 text-base font-medium">
              {extraCopies > 0
                ? `${extraCopies} extra ${extraCopies === 1 ? "copy" : "copies"} found. Remove them before calibration.`
                : "No extra copies left. Next step: calibration."}
            </p>
          ) : null}
          {tab === "calibration" ? (
            <CalibrationPanel
              extraCopies={extraCopies}
              onDiscard={async () => { await run(() => discardCalibrationSamples(review.id), "Calibration reset.", "Could not reset the calibration."); }}
              records={records}
              decisions={decisions}
              consensus={consensus}
              criteria={criteria}
              onSaveConsensus={(recordId, values) => run(
                () => saveConsensus({ recordId, decision: values.decision, criterionCode: values.criterionCode, note: values.note }, userId!),
                "Consensus saved.",
                "Could not save the consensus.",
              )}
              onDraw={async (size) => { await run(() => drawCalibrationSample(review.id, size), "Sample drawn.", "Could not draw the sample."); }}
            />
          ) : null}
          {nextStep ? (
            <div className="flex justify-end">
              {/* Duplicates have to be removed before moving on. */}
              <Button variant="outline" disabled={tab === "duplicates" && extraCopies > 0} onClick={() => setTab(nextStep.stage)}>
                Next: {nextStep.label}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </>
  );

  // Title and abstract lists every record, duplicates included, so the status filters work as usual.
  const stageIds = tab === "title_abstract" || tab === "duplicates" ? null : new Set(recordsForStage(records, tab).map((record) => record.id));

  const dual: ScreeningDualMode = {
    subtitle: `Dual independent screening. ${slot ? `You are Reviewer ${slot}.` : me?.is_adjudicator ? "You are the adjudicator." : "You are not a reviewer."}`,
    header,
    actions: (
      <>
        <Button onClick={exportAudit} disabled={records.length === 0}>
          <Download className="mr-2 h-4 w-4" />Export audit trail
        </Button>
      </>
    ),
    scope: (record) => !stageIds || stageIds.has(record.id),
    statuses: STAGE_STATUSES[tab].map((key) => ({ key, label: statusLabel(key) })),
    statusOf,
    defaultStatus: tab === "duplicates" && marked > 0 ? "duplicate" : undefined,
    statusBadge: (record) => {
      const key = statusOf(record);
      const untouched = tab === "duplicates" && key === "unclassified";
      return <StatusBadge tone={STATUS_TONES[key]}>{untouched && keptIds.has(record.id) ? "Kept" : statusLabel(key)}</StatusBadge>;
    },
    canMarkDuplicate,
    bulkBar: (selection: BulkSelection) => <DualBulkBar selection={selection} actions={bulkActions(selection.selected)} criteria={criteria} />,
    decisionArea: (record) => {
      if (record.status === "duplicate") {
        return (
          <div className="border-t pt-3">
            <Button size="sm" variant="outline" onClick={() => setStatus([record], "unclassified")}>Not a duplicate</Button>
          </div>
        );
      }
      if (tab === "duplicates") return null;
      const rows = byRecord.get(`${record.id}:${tab}`) ?? [];
      const mayResolve =
        record.ft_outcome === "conflict" && tab === "full_text"
        && (Boolean(me?.is_adjudicator) || rows.some((row) => row.reviewer_id === userId));
      const area = (
        <DualDecisionArea
          fullText={tab === "full_text"}
          decisions={rows}
          criteria={criteria}
          userId={userId!}
          canScreen={slot != null}
          onDecide={async (values, existingId) => {
            await run(() => decide(tab, record.id, values, existingId), "Decision saved.", "Could not save the decision.");
          }}
          onResolve={mayResolve ? (values) => resolve(record.id, values) : undefined}
        />
      );
      return (
        <>
          {tab === "full_text" ? (
            <RetrievalPanel
              record={record}
              onChange={async (patch) => { await run(() => updateRetrieval(record.id, patch), "Retrieval updated.", "Could not update the retrieval."); }}
              onUpload={async (file) => { await run(() => uploadRecordPdf(record.id, file, userId!), "PDF uploaded.", "Could not upload the PDF."); }}
            />
          ) : null}
          {area}
          <CopyButton
            label="Copy for AI"
            getText={() => buildAiMessage(
              record,
              tab === "full_text",
              records.filter((other) => other.status === "duplicate" && findKeptCopy(other, records)?.id === record.id),
            )}
          />
        </>
      );
    },
  };

  // Remounting per stage clears the selection; the filters are restored from the address.
  return <Screening key={tab} dual={dual} />;
};

export default DualScreening;
