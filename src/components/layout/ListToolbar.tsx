import type { ReactNode } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";

// Shared filter bar for list pages: search, sort, a collapsible "Filters" panel and
// optional always-visible rows of quick filters (see FilterChipRow).

export const FILTER_SELECT_CLASS = "h-10 border-border/70";

type ListToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchLabel: string;
  sort: ReactNode;
  filtersOpen: boolean;
  onFiltersOpenChange: (open: boolean) => void;
  activeFilterCount: number;
  quickFilters?: ReactNode;
  advancedFilters?: ReactNode;
  onClear: () => void;
};

export const ListToolbar = ({
  search,
  onSearchChange,
  searchPlaceholder,
  searchLabel,
  sort,
  filtersOpen,
  onFiltersOpenChange,
  activeFilterCount,
  quickFilters,
  advancedFilters,
  onClear,
}: ListToolbarProps) => (
  <div className="rounded-xl border border-border/70 bg-card/70 p-3 shadow-sm sm:p-4">
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_auto]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-10 border-border/70 pl-10"
          aria-label={searchLabel}
        />
      </div>

      {sort}

      <Collapsible open={filtersOpen} onOpenChange={onFiltersOpenChange} className="contents">
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="h-10 w-full border-border/70 lg:w-auto" aria-label="Toggle advanced filters">
            <SlidersHorizontal className="mr-2 h-4 w-4" />
            Filters
            {activeFilterCount > 0 ? <Badge variant="secondary" className="ml-2 text-[11px]">{activeFilterCount}</Badge> : null}
          </Button>
        </CollapsibleTrigger>

        {quickFilters ? <div className="space-y-3 lg:col-span-3">{quickFilters}</div> : null}

        {advancedFilters ? (
          <CollapsibleContent className="lg:col-span-3">
            <div className="rounded-lg border border-border/60 bg-background/60 p-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{advancedFilters}</div>
              <div className="mt-3 flex justify-end">
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground" onClick={onClear}>
                  Clear filters
                </Button>
              </div>
            </div>
          </CollapsibleContent>
        ) : null}
      </Collapsible>
    </div>
  </div>
);

export const FilterChipRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-background/50 p-2">
    <span className="px-1 text-sm font-medium text-muted-foreground">{label}</span>
    {children}
  </div>
);

export const FilterChip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) => (
  <Button
    type="button"
    size="sm"
    variant={active ? "default" : "outline"}
    className={active ? "h-8" : "h-8 border-border/70"}
    aria-pressed={active}
    onClick={onClick}
  >
    {children}
  </Button>
);
