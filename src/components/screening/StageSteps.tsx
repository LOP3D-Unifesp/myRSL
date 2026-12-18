import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Step<K extends string> = { stage: K; label: string; detail: string };

type Props<K extends string> = { steps: Step<K>[]; current: K; onChange: (stage: K) => void; label?: string };

// The steps of a task in order, with where each one stands.
const StageSteps = <K extends string,>({ steps, current, onChange, label = "Screening stages" }: Props<K>) => (
  <nav aria-label={label} className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
    {steps.map((step, index) => {
      const active = step.stage === current;
      return (
        <div key={step.stage} className="flex flex-1 items-stretch gap-2">
          <button
            type="button"
            aria-current={active ? "step" : undefined}
            onClick={() => onChange(step.stage)}
            className={cn(
              "flex flex-1 items-center gap-3 whitespace-nowrap rounded-xl border p-3 text-left transition-colors",
              active ? "border-primary bg-primary/10" : "border-border/70 bg-card hover:bg-muted/40",
            )}
          >
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base font-semibold", active ? "bg-primary text-primary-foreground" : "bg-muted")}>
              {index + 1}
            </span>
            <span>
              <span className="block font-semibold">{step.label}</span>
              <span className="block text-base text-muted-foreground">{step.detail}</span>
            </span>
          </button>
          {index < steps.length - 1 ? <ChevronRight aria-hidden className="hidden h-4 w-4 shrink-0 self-center text-muted-foreground sm:block" /> : null}
        </div>
      );
    })}
  </nav>
);

export default StageSteps;
