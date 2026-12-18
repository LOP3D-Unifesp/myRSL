import { Fragment, type ReactNode } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";

export type FlowRow = { main: ReactNode; side?: ReactNode };

const COLUMNS = "grid gap-2 sm:grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1fr)]";

const DownArrow = () => (
  <div className={COLUMNS}>
    <ArrowDown aria-hidden className="mx-auto my-1 h-5 w-5 text-primary" />
  </div>
);

// Arrow between two stages, indented by the label width and gap so it lines up with the others.
export const StageArrow = () => (
  <div className="pl-12">
    <DownArrow />
  </div>
);

// A named stage of the flow: the vertical label and its rows of boxes.
const FlowStage = ({ label, rows }: { label: string; rows: FlowRow[] }) => (
  <div className="flex gap-3">
    <div className="flex w-9 shrink-0 items-center justify-center rounded-lg bg-primary py-3 text-primary-foreground">
      <span className="rotate-180 text-sm font-semibold [writing-mode:vertical-rl]">{label}</span>
    </div>
    <div className="min-w-0 flex-1">
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <DownArrow /> : null}
          <div className={COLUMNS}>
            <div>{row.main}</div>
            {row.side ? (
              <>
                <ArrowRight aria-hidden className="hidden h-5 w-5 self-center text-primary sm:block" />
                <div>{row.side}</div>
              </>
            ) : null}
          </div>
        </Fragment>
      ))}
    </div>
  </div>
);

export default FlowStage;
