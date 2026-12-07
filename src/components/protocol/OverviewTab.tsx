import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import KeywordsEditor, { type KeywordForm } from "@/components/protocol/KeywordsEditor";
import ScopeTab, { type ScopeValues } from "@/components/protocol/ScopeTab";
import type { Picoc, ReviewType } from "@/lib/protocol";

export type OverviewValues = ScopeValues & {
  title: string;
  objective: string;
  review_type: ReviewType;
  picoc: Picoc;
  keywords: KeywordForm[];
  search_string: string;
};

type Props = {
  values: OverviewValues;
  periodError: string | null;
  onChange: (values: OverviewValues) => void;
};

type FrameworkField = { key: keyof Picoc; letter: string; label: string; hint: string };

const PICOC_FIELDS: FrameworkField[] = [
  { key: "population",   letter: "P", label: "Population",   hint: "Who is studied" },
  { key: "intervention", letter: "I", label: "Intervention", hint: "What is applied or evaluated" },
  { key: "comparison",   letter: "C", label: "Comparison",   hint: "Optional" },
  { key: "outcome",      letter: "O", label: "Outcome",      hint: "What is measured" },
  { key: "context",      letter: "C", label: "Context",      hint: "Where it happens" },
];

const PCC_FIELDS: FrameworkField[] = [
  { key: "population", letter: "P", label: "Population", hint: "Who is studied" },
  { key: "concept",    letter: "C", label: "Concept",    hint: "What is being studied (devices, methods, technologies)" },
  { key: "context",    letter: "C", label: "Context",    hint: "Setting and circumstances" },
];

const OverviewTab = ({ values, periodError, onChange }: Props) => {
  const isScoping = values.review_type === "scoping";
  const fields = isScoping ? PCC_FIELDS : PICOC_FIELDS;
  const frameworkLabel = isScoping ? "PCC (JBI)" : "PICOC";
  const frameworkHint = isScoping
    ? "The JBI scoping review framework: population, concept and context."
    : "The framework behind the question: who, what, against what, measured how, and where.";

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="protocol-title">Title</Label>
          <Input id="protocol-title" value={values.title} onChange={(e) => onChange({ ...values, title: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="protocol-objective">Objective</Label>
          <Textarea id="protocol-objective" rows={4} value={values.objective} onChange={(e) => onChange({ ...values, objective: e.target.value })} />
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-base font-semibold">Review framework</h3>
          <p className="text-sm text-muted-foreground">Choose the framework that matches your review type.</p>
        </div>
        <RadioGroup
          value={values.review_type}
          onValueChange={(v) => {
            const review_type = v as ReviewType;
            // Concept starts from Intervention only on the switch, so it never goes stale behind a PICOC review.
            const concept = review_type === "scoping" && !values.picoc.concept ? values.picoc.intervention : values.picoc.concept;
            onChange({ ...values, review_type, picoc: { ...values.picoc, concept } });
          }}
          className="flex flex-wrap gap-4"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="systematic" id="type-systematic" />
            <Label htmlFor="type-systematic" className="cursor-pointer font-normal">Systematic Review · PICOC</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="scoping" id="type-scoping" />
            <Label htmlFor="type-scoping" className="cursor-pointer font-normal">Scoping Review · PCC (JBI)</Label>
          </div>
        </RadioGroup>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-base font-semibold">{frameworkLabel}</h3>
          <p className="text-sm text-muted-foreground">{frameworkHint}</p>
        </div>
        <div className="divide-y rounded-lg border">
          {fields.map(({ key, letter, label, hint }) => (
            <div key={`${key}-${letter}`} className="grid gap-3 p-4 sm:grid-cols-[3.5rem_1fr]">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-xl font-semibold text-primary" aria-hidden>
                {letter}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <Label htmlFor={`picoc-${key}`} className="text-sm font-semibold">{label}</Label>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </div>
                <Textarea
                  id={`picoc-${key}`}
                  rows={2}
                  value={values.picoc[key]}
                  onChange={(e) => onChange({ ...values, picoc: { ...values.picoc, [key]: e.target.value } })}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <KeywordsEditor items={values.keywords} onChange={(keywords) => onChange({ ...values, keywords })} />

      <section className="space-y-2">
        <Label htmlFor="protocol-search-string">Search string</Label>
        <Textarea
          id="protocol-search-string"
          rows={6}
          className="font-mono text-sm"
          value={values.search_string}
          onChange={(e) => onChange({ ...values, search_string: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">The base string; each database can keep its own adapted version in the Databases tab.</p>
      </section>

      <ScopeTab values={values} periodError={periodError} onChange={(scope) => onChange({ ...values, ...scope })} />
    </div>
  );
};

export default OverviewTab;
