import { BookOpen, CircleCheck, CircleX, CopyX, Database, Download, FileSearch, FileText, FileX, Search } from "lucide-react";
import FlowNode from "@/components/screening/FlowNode";
import FlowStage, { StageArrow } from "@/components/screening/FlowStage";
import { Button } from "@/components/ui/button";
import { buildDualFlow } from "@/lib/dual-screening";
import { downloadPrismaFigure } from "@/lib/prisma-figure";
import type { ProtocolCriterion } from "@/lib/protocol";
import type { ScreeningRecord } from "@/lib/screening";

// PRISMA-ScR flow that fills in as the screening advances. Stages not started yet are dashed.
const DualFlow = ({ records, criteria }: { records: ScreeningRecord[]; criteria: ProtocolCriterion[] }) => {
  const flow = buildDualFlow(records);
  const taStarted = flow.taPending < flow.toScreen;
  const ftStarted = flow.ftPending < flow.fullText;
  const ta = (value: number) => (taStarted ? value : null);
  const ft = (value: number) => (ftStarted ? value : null);

  return (
    <div className="mx-auto max-w-4xl" aria-label="PRISMA-ScR flow">
      <div className="flex justify-end gap-2 pb-3">
        {(["png", "svg"] as const).map((format) => (
          <Button key={format} size="sm" variant="outline" disabled={records.length === 0} onClick={() => downloadPrismaFigure(records, criteria, format)}>
            <Download className="mr-1 h-4 w-4" />Figure ({format.toUpperCase()})
          </Button>
        ))}
      </div>

      <FlowStage
        label="Identification"
        rows={[{
          main: (
            <FlowNode icon={Database} title="Records identified" value={flow.identified}>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {flow.bySource.map((item) => (
                  <li key={item.source}>{item.source}: <strong className="text-foreground">{item.count}</strong></li>
                ))}
              </ul>
            </FlowNode>
          ),
          side: <FlowNode icon={CopyX} tone="excluded" title="Duplicates removed" value={flow.duplicates} />,
        }]}
      />
      <StageArrow />
      <FlowStage
        label="Screening"
        rows={[
          {
            main: (
              <FlowNode icon={Search} title="Records screened (title and abstract)" value={flow.toScreen}>
                {flow.taPending > 0 ? `${flow.taPending} still to be decided by both` : "All decided"}
              </FlowNode>
            ),
            side: <FlowNode icon={CircleX} tone="excluded" title="Records excluded" value={ta(flow.taExcluded)} />,
          },
          {
            main: <FlowNode icon={FileSearch} title="Reports sought for retrieval" value={ta(flow.fullText)} />,
            side: <FlowNode icon={FileX} tone="excluded" title="Reports not retrieved" value={ta(flow.notRetrieved)} />,
          },
          {
            main: (
              <FlowNode icon={FileText} title="Reports assessed for eligibility" value={ta(flow.assessed)}>
                {flow.ftPending > 0 ? <span className="block">{flow.ftPending} still to be decided by both</span> : null}
                {flow.ftConflicts > 0 ? <span className="block">{flow.ftConflicts} in conflict</span> : null}
              </FlowNode>
            ),
            side: (
              <FlowNode icon={BookOpen} tone="excluded" title="Reports excluded" value={ft(flow.ftExcluded)}>
                <ul className="space-y-1">
                  {flow.ftExcludedByCode.map((item) => (
                    <li key={item.code}>
                      <strong className="text-foreground">{item.count}</strong> {item.code}: {criteria.find((c) => c.code === item.code)?.text ?? ""}
                    </li>
                  ))}
                </ul>
              </FlowNode>
            ),
          },
        ]}
      />
      <StageArrow />
      <FlowStage
        label="Included"
        rows={[{
          main: (
            <FlowNode icon={CircleCheck} title="Studies included" value={ft(flow.included)}>
              L1: {flow.includedL1} · L2: {flow.includedL2}
            </FlowNode>
          ),
        }]}
      />
    </div>
  );
};

export default DualFlow;
