import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ListChecks, Loader2, Quote, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ListPagination from "@/components/layout/ListPagination";
import { FILTER_SELECT_CLASS, FilterChip, FilterChipRow, ListToolbar } from "@/components/layout/ListToolbar";
import PageHeader from "@/components/layout/PageHeader";
import PageState from "@/components/layout/PageState";
import BulkActionBar from "@/components/screening/BulkActionBar";
import DuplicatesDialog from "@/components/screening/DuplicatesDialog";
import ImportDialog from "@/components/screening/ImportDialog";
import ScreeningRecordCard from "@/components/screening/ScreeningRecordCard";
import { useAuthUserId } from "@/contexts/auth-user-id";
import { articleKeys, protocolKeys, screeningKeys } from "@/lib/article-query-keys";
import { fetchArticleSummaries } from "@/lib/articles";
import {
  categoryLabel,
  documentCategory,
  isDocumentCategory,
  sortCategories,
  type DocumentCategory,
} from "@/lib/document-types";
import { fetchProtocolCriteria } from "@/lib/protocol";
import {
  SCREENING_STATUSES,
  SCREENING_STATUS_LABELS,
  enrichScreeningRecords,
  fetchScreeningRecords,
  isScreeningStatus,
  saveBulkScreeningDecision,
  saveScreeningDecision,
  type ScreeningDecision,
  type ScreeningRecord,
  type ScreeningStatus,
} from "@/lib/screening";
import { createArticleFromRecord } from "@/lib/screening-article";
import { findDuplicateGroups, findKeptCopy } from "@/lib/screening-duplicates";
import type { ParsifalImportResult } from "@/lib/screening-import";

const PAGE_SIZE = 25;


type ArticleFilter = "all" | "linked" | "unlinked";
type ScreeningSort = "title_asc" | "year_desc" | "year_asc" | "database" | "decided_desc" | "citations_desc";

function parseArticleFilter(value: string | null): ArticleFilter {
  return value === "linked" || value === "unlinked" ? value : "all";
}

function parseSort(value: string | null): ScreeningSort {
  return value === "year_desc" || value === "year_asc" || value === "database" || value === "decided_desc" || value === "citations_desc" ? value : "title_asc";
}

export type BulkSelection = {
  selected: ScreeningRecord[];
  filteredCount: number;
  selectAllFiltered: () => void;
  clear: () => void;
};

// How dual independent screening changes this page. Everything else (filters, sorting, cards,
// selection, duplicates, citations) is the same.
export type ScreeningDualMode = {
  subtitle: string;
  header: (openDuplicates: () => void) => ReactNode;
  actions: ReactNode;
  scope: (record: ScreeningRecord) => boolean;
  // The status filters of the current stage, and where each record stands in it.
  statuses: Array<{ key: string; label: string }>;
  statusOf: (record: ScreeningRecord) => string;
  // Filter the stage opens with, until another one is chosen.
  defaultStatus?: string;
  statusBadge: (record: ScreeningRecord) => ReactNode;
  decisionArea: (record: ScreeningRecord) => ReactNode;
  bulkBar: (selection: BulkSelection) => ReactNode;
  canMarkDuplicate: (record: ScreeningRecord) => boolean;
};

const Screening = ({ dual }: { dual?: ScreeningDualMode }) => {
  const userId = useAuthUserId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = searchParams.get("status") ?? "";
  // Dual screening has its own values (waiting, conflict), so this is a plain string.
  const [chosenStatus, setStatus] = useState<string>(dual || isScreeningStatus(initialStatus) ? initialStatus : "");
  const status = chosenStatus || dual?.defaultStatus || "all";
  const [source, setSource] = useState(searchParams.get("database") ?? "all");
  const initialType = searchParams.get("type");
  const [typeFilter, setTypeFilter] = useState<DocumentCategory | "all">(isDocumentCategory(initialType) ? initialType : "all");
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [yearFrom, setYearFrom] = useState(searchParams.get("year_from") ?? "all");
  const [yearTo, setYearTo] = useState(searchParams.get("year_to") ?? "all");
  const [criterionFilter, setCriterionFilter] = useState(searchParams.get("criterion") ?? "all");
  const [articleFilter, setArticleFilter] = useState<ArticleFilter>(parseArticleFilter(searchParams.get("article")));
  const [abstractFilter, setAbstractFilter] = useState(searchParams.get("abstract") ?? "all");
  const [sort, setSort] = useState<ScreeningSort>(parseSort(searchParams.get("sort")));
  const [page, setPage] = useState(Math.max(1, Number(searchParams.get("page")) || 1));
  const [showAdvanced, setShowAdvanced] = useState(
    ["type", "year_from", "year_to", "criterion", "article", "abstract"].some((key) => searchParams.has(key)),
  );
  const [fetchingCitations, setFetchingCitations] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const { data: allRecords = [], isLoading } = useQuery({ queryKey: screeningKeys.records(userId), queryFn: fetchScreeningRecords, enabled: Boolean(userId) });
  const { data: criteria = [] } = useQuery({
    queryKey: [...protocolKeys.protocol(userId), "criteria"],
    queryFn: fetchProtocolCriteria,
    enabled: Boolean(userId),
  });

  // In dual screening each tab lists only the records of its stage.
  const records = useMemo(() => (dual ? allRecords.filter(dual.scope) : allRecords), [allRecords, dual]);

  const sources = useMemo(
    () => Array.from(new Set(records.map((record) => record.source_database).filter(Boolean) as string[])).sort(),
    [records],
  );

  // Every type present in the review, so the filter keeps listing a type even when its count is 0 right now.
  const allTypes = useMemo(() => sortCategories(new Set(records.map((record) => documentCategory(record.document_type)))), [records]);

  const years = useMemo(
    () => Array.from(new Set(records.map((record) => record.year).filter((year): year is number => year != null))).sort((x, y) => y - x),
    [records],
  );

  const criterionCodes = useMemo(
    () => Array.from(new Set(records.map((record) => record.criterion_code).filter(Boolean) as string[])).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })),
    [records],
  );

  // Whether a record passes the active filters. `skip` leaves one filter out, which is how the chips and the
  // type list count what each option would show on top of all the other filters.
  const matchesFilters = useMemo(() => {
    const term = search.trim().toLowerCase();
    const from = yearFrom === "all" ? null : Number(yearFrom);
    const to = yearTo === "all" ? null : Number(yearTo);
    return (record: ScreeningRecord, skip?: "status" | "source" | "type") => {
      if (skip !== "status" && status !== "all" && (dual ? dual.statusOf(record) : record.status) !== status) return false;
      if (skip !== "source" && source !== "all" && record.source_database !== source) return false;
      if (skip !== "type" && typeFilter !== "all" && documentCategory(record.document_type) !== typeFilter) return false;
      if (from != null && (record.year == null || record.year < from)) return false;
      if (to != null && (record.year == null || record.year > to)) return false;
      if (criterionFilter === "none" && record.criterion_code) return false;
      if (criterionFilter !== "all" && criterionFilter !== "none" && record.criterion_code !== criterionFilter) return false;
      if (articleFilter === "linked" && !record.article_id) return false;
      if (articleFilter === "unlinked" && record.article_id) return false;
      if (abstractFilter !== "all" && Boolean(record.abstract) !== (abstractFilter === "with")) return false;
      if (!term) return true;
      return [record.title, record.authors, record.doi, record.journal, record.comments].filter(Boolean).join(" ").toLowerCase().includes(term);
    };
  }, [dual, status, source, typeFilter, search, yearFrom, yearTo, criterionFilter, articleFilter, abstractFilter]);

  const facets = useMemo(() => {
    const byStatus = new Map<string, number>();
    const bySource = new Map<string, number>();
    const byType = new Map<DocumentCategory, number>();
    let statusAll = 0;
    let sourceAll = 0;
    for (const record of records) {
      if (matchesFilters(record, "status")) {
        statusAll += 1;
        const key = dual ? dual.statusOf(record) : record.status;
        byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
      }
      if (matchesFilters(record, "source")) {
        sourceAll += 1;
        const name = record.source_database;
        if (name) bySource.set(name, (bySource.get(name) ?? 0) + 1);
      }
      if (matchesFilters(record, "type")) {
        const category = documentCategory(record.document_type);
        byType.set(category, (byType.get(category) ?? 0) + 1);
      }
    }
    return { byStatus, bySource, byType, statusAll, sourceAll };
  }, [dual, records, matchesFilters]);

  const filtered = useMemo(() => {
    const rows = records.filter((record) => matchesFilters(record));

    const byTitle = (x: ScreeningRecord, y: ScreeningRecord) => (x.title ?? "").localeCompare(y.title ?? "");
    return [...rows].sort((x, y) => {
      if (sort === "year_desc") return (y.year ?? 0) - (x.year ?? 0) || byTitle(x, y);
      if (sort === "year_asc") return (x.year ?? 9999) - (y.year ?? 9999) || byTitle(x, y);
      if (sort === "database") return (x.source_database ?? "").localeCompare(y.source_database ?? "") || byTitle(x, y);
      if (sort === "citations_desc") return (y.citation_count ?? -1) - (x.citation_count ?? -1) || byTitle(x, y);
      if (sort === "decided_desc") return (y.screened_at ?? "").localeCompare(x.screened_at ?? "") || byTitle(x, y);
      return byTitle(x, y);
    });
  }, [records, matchesFilters, sort]);

  // The selection only makes sense for the list it was made on.
  useEffect(() => {
    setSelected(new Set());
  }, [status, source, typeFilter, search, yearFrom, yearTo, criterionFilter, articleFilter, abstractFilter]);

  const duplicateGroups = useMemo(
    () => (duplicatesOpen ? findDuplicateGroups(dual ? allRecords.filter(dual.canMarkDuplicate) : allRecords) : []),
    [duplicatesOpen, allRecords, dual],
  );

  const advancedFiltersCount =
    (typeFilter !== "all" ? 1 : 0)
    + (yearFrom !== "all" ? 1 : 0)
    + (yearTo !== "all" ? 1 : 0)
    + (criterionFilter !== "all" ? 1 : 0)
    + (articleFilter !== "all" ? 1 : 0)
    + (abstractFilter !== "all" ? 1 : 0);

  const clearFilters = () => {
    setStatus("all");
    setSource("all");
    setTypeFilter("all");
    setSearch("");
    setYearFrom("all");
    setYearTo("all");
    setCriterionFilter("all");
    setArticleFilter("all");
    setAbstractFilter("all");
    setSort("title_asc");
    setPage(1);
  };

  // Shows the copy that stayed, by searching for it with the other filters cleared.
  const showKept = (kept: ScreeningRecord) => {
    clearFilters();
    setSearch(kept.doi || kept.title || "");
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    // "All" is only written when the stage would otherwise open on another filter.
    if (chosenStatus && (chosenStatus !== "all" || dual?.defaultStatus)) params.set("status", chosenStatus);
    if (source !== "all") params.set("database", source);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (yearFrom !== "all") params.set("year_from", yearFrom);
    if (yearTo !== "all") params.set("year_to", yearTo);
    if (criterionFilter !== "all") params.set("criterion", criterionFilter);
    if (articleFilter !== "all") params.set("article", articleFilter);
    if (abstractFilter !== "all") params.set("abstract", abstractFilter);
    if (sort !== "title_asc") params.set("sort", sort);
    if (currentPage > 1) params.set("page", String(currentPage));
    if (params.toString() !== searchParams.toString()) setSearchParams(params, { replace: true });
  }, [search, chosenStatus, dual?.defaultStatus, source, typeFilter, yearFrom, yearTo, criterionFilter, articleFilter, abstractFilter, sort, currentPage, searchParams, setSearchParams]);

  // Decisions also change which articles are included.
  const refresh = () =>
    Promise.all([screeningKeys.records(userId), articleKeys.all(userId)].map((queryKey) => queryClient.invalidateQueries({ queryKey })));

  const handleSave = async (id: string, decision: ScreeningDecision) => {
    const current = records.find((r) => r.id === id);
    try {
      const currentStatus = current?.status && isScreeningStatus(current.status) ? current.status : undefined;
      await saveScreeningDecision(id, decision, currentStatus, current?.article_id);
      await refresh();
      toast.success("Decision saved.");
    } catch {
      toast.error("Failed to save the decision.");
      throw new Error("save failed");
    }
  };

  const handleFetchCitations = async () => {
    setFetchingCitations(true);
    try {
      const result = await enrichScreeningRecords();
      await refresh();
      if (result.checked === 0) toast.info("No records are waiting for citation data.");
      else toast.success(`Citation data found for ${result.updated} of ${result.checked} records.`);
    } catch {
      toast.error("Could not fetch citations right now. Try again later.");
    } finally {
      setFetchingCitations(false);
    }
  };

  const selectedRecords = useMemo(() => records.filter((record) => selected.has(record.id)), [records, selected]);
  const allFilteredSelected = filtered.length > 0 && filtered.every((record) => selected.has(record.id));

  const getBulkImpact = (target: ScreeningStatus) => ({
    decided: selectedRecords.filter((record) => record.status !== "unclassified" && record.status !== target).length,
    linked: selectedRecords.filter((record) => record.status === "accepted" && record.article_id && target !== "accepted").length,
  });

  const applyBulk = async (targets: ScreeningRecord[], decisionStatus: ScreeningStatus, criterionCode: string | null) => {
    setBulkBusy(true);
    try {
      const count = await saveBulkScreeningDecision(
        targets.map((record) => ({ id: record.id, status: record.status, article_id: record.article_id })),
        { status: decisionStatus, criterion_code: criterionCode },
      );
      await refresh();
      setSelected(new Set());
      toast.success(`${count} records marked as ${SCREENING_STATUS_LABELS[decisionStatus].toLowerCase()}.`);
    } catch {
      toast.error("Failed to update the selected records.");
      throw new Error("bulk failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkApply = async (decisionStatus: ScreeningStatus, criterionCode: string | null) => {
    try {
      await applyBulk(selectedRecords, decisionStatus, criterionCode);
    } catch {
      // already reported with a toast
    }
  };

  const handleApplyDuplicates = async (targets: { id: string }[]) => {
    const ids = new Set(targets.map((target) => target.id));
    await applyBulk(allRecords.filter((record) => ids.has(record.id)), "duplicate", null);
  };

  const togglePage = (checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const record of pageRows) {
        if (checked) next.add(record.id);
        else next.delete(record.id);
      }
      return next;
    });

  const toggleRow = (id: string, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const handleImported = (result: ParsifalImportResult) => {
    refresh();
    toast.success(`Import complete: ${result.inserted} new, ${result.updated} updated, ${result.linked} linked to articles${result.failed ? `, ${result.failed} failed` : ""}.`);
  };

  const handleCreateArticle = async (record: ScreeningRecord) => {
    try {
      const summaries = await queryClient.fetchQuery({ queryKey: articleKeys.all(userId), queryFn: fetchArticleSummaries });
      const articleId = await createArticleFromRecord(record, summaries.map((item) => item.study_id));
      await refresh();
      toast.success("Article created from the record.");
      navigate(`/articles/${articleId}/edit`);
    } catch {
      toast.error("Could not create the article.");
    }
  };

  const statusOptions = dual?.statuses ?? SCREENING_STATUSES.map((item) => ({ key: item as string, label: SCREENING_STATUS_LABELS[item] }));
  const statusChips = [
    { key: "all", label: "All", count: facets.statusAll },
    ...statusOptions.map((item) => ({ ...item, count: facets.byStatus.get(item.key) ?? 0 })),
  ];

  return (
    <div className="page-container">
      <PageHeader
        title="Screening"
        subtitle={dual?.subtitle ?? "Records identified in the searches and the decision taken on each one."}
        titleIcon={<ListChecks className="h-6 w-6" />}
        actions={(
          <>
            {/* In dual screening, duplicates have their own step. */}
            {dual ? null : (
              <Button variant="outline" onClick={() => setDuplicatesOpen(true)} disabled={allRecords.length === 0}>
                <Copy className="mr-2 h-4 w-4" />Find duplicates
              </Button>
            )}
            <Button variant="outline" onClick={handleFetchCitations} disabled={fetchingCitations || allRecords.length === 0}>
              {fetchingCitations ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Quote className="mr-2 h-4 w-4" />}Fetch citations
            </Button>
            {dual ? dual.actions : <Button onClick={() => setImportOpen(true)}><Upload className="mr-2 h-4 w-4" />Import from Parsifal</Button>}
          </>
        )}
      />

      {dual?.header(() => setDuplicatesOpen(true))}

      <ListToolbar
        search={search}
        onSearchChange={(value) => { setSearch(value); setPage(1); }}
        searchPlaceholder="Search title, authors, journal, DOI, or comments..."
        searchLabel="Search records"
        sort={(
          <Select value={sort} onValueChange={(value) => { setSort(parseSort(value)); setPage(1); }}>
            <SelectTrigger aria-label="Sort" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="title_asc">Sort: Title (A-Z)</SelectItem>
              <SelectItem value="year_desc">Sort: Year (Newest)</SelectItem>
              <SelectItem value="year_asc">Sort: Year (Oldest)</SelectItem>
              <SelectItem value="citations_desc">Sort: Most cited</SelectItem>
              <SelectItem value="database">Sort: Database</SelectItem>
              <SelectItem value="decided_desc">Sort: Recently decided</SelectItem>
            </SelectContent>
          </Select>
        )}
        filtersOpen={showAdvanced}
        onFiltersOpenChange={setShowAdvanced}
        activeFilterCount={advancedFiltersCount}
        onClear={clearFilters}
        quickFilters={(
          <>
            <FilterChipRow label="Status">
              {statusChips.map((chip) => (
                <FilterChip key={chip.key} active={status === chip.key} onClick={() => { setStatus(chip.key); setPage(1); }}>
                  {chip.label} ({chip.count})
                </FilterChip>
              ))}
            </FilterChipRow>
            {sources.length > 1 ? (
              <FilterChipRow label="Database">
                <FilterChip active={source === "all"} onClick={() => { setSource("all"); setPage(1); }}>
                  All ({facets.sourceAll})
                </FilterChip>
                {sources.map((name) => (
                  <FilterChip key={name} active={source === name} onClick={() => { setSource(name); setPage(1); }}>
                    {name} ({facets.bySource.get(name) ?? 0})
                  </FilterChip>
                ))}
              </FilterChipRow>
            ) : null}
          </>
        )}
        advancedFilters={(
          <>
            <Select
              value={yearFrom}
              onValueChange={(value) => {
                setYearFrom(value);
                if (yearTo !== "all" && value !== "all" && Number(value) > Number(yearTo)) setYearTo(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Year from" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Year From</SelectItem>
                {years.map((year) => <SelectItem key={`from-${year}`} value={String(year)}>From {year}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select
              value={yearTo}
              onValueChange={(value) => {
                setYearTo(value);
                if (yearFrom !== "all" && value !== "all" && Number(value) < Number(yearFrom)) setYearFrom(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Year to" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Year To</SelectItem>
                {years.map((year) => <SelectItem key={`to-${year}`} value={String(year)}>To {year}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={typeFilter} onValueChange={(value) => { setTypeFilter(isDocumentCategory(value) ? value : "all"); setPage(1); }}>
              <SelectTrigger aria-label="Type" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Type: Any</SelectItem>
                {allTypes.map((category) => (
                  <SelectItem key={category} value={category}>{categoryLabel(category)} ({facets.byType.get(category) ?? 0})</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={criterionFilter} onValueChange={(value) => { setCriterionFilter(value); setPage(1); }}>
              <SelectTrigger aria-label="Criterion" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
              <SelectContent className="max-w-[min(42rem,92vw)]">
                <SelectItem value="all">All Criteria</SelectItem>
                <SelectItem value="none">No criterion</SelectItem>
                {criterionCodes.map((code) => {
                  const text = criteria.find((item) => item.code === code)?.text;
                  return <SelectItem key={code} value={code} className="whitespace-normal leading-snug">{text ? `${code} - ${text}` : code}</SelectItem>;
                })}
              </SelectContent>
            </Select>

            <Select value={articleFilter} onValueChange={(value) => { setArticleFilter(parseArticleFilter(value)); setPage(1); }}>
              <SelectTrigger aria-label="Article" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Article: Any</SelectItem>
                <SelectItem value="linked">With article</SelectItem>
                <SelectItem value="unlinked">Without article</SelectItem>
              </SelectContent>
            </Select>

            <Select value={abstractFilter} onValueChange={(value) => { setAbstractFilter(value); setPage(1); }}>
              <SelectTrigger aria-label="Abstract" className={FILTER_SELECT_CLASS}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Abstract: Any</SelectItem>
                <SelectItem value="with">With abstract</SelectItem>
                <SelectItem value="without">Without abstract</SelectItem>
              </SelectContent>
            </Select>

          </>
        )}
      />

      {dual ? dual.bulkBar({
        selected: selectedRecords,
        filteredCount: filtered.length,
        selectAllFiltered: () => setSelected(new Set(filtered.map((record) => record.id))),
        clear: () => setSelected(new Set()),
      }) : (
      <BulkActionBar
        selectedCount={selected.size}
        filteredCount={filtered.length}
        allFilteredSelected={allFilteredSelected}
        criteria={criteria}
        busy={bulkBusy}
        getImpact={getBulkImpact}
        onSelectAllFiltered={() => setSelected(new Set(filtered.map((record) => record.id)))}
        onClear={() => setSelected(new Set())}
        onApply={handleBulkApply}
      />
      )}

      {isLoading ? (
        <PageState title="Loading records..." description="Please wait while we fetch your records." />
      ) : allRecords.length === 0 ? (
        <PageState
          icon={<ListChecks className="h-12 w-12" />}
          title="No records yet"
          description={dual ? "Upload the .bib/.nbib/.ris files in the Protocol databases." : "Import the articles export from Parsifal, or upload a .bib/.nbib/.ris file in the Protocol databases."}
        />
      ) : filtered.length === 0 ? (
        <PageState
          icon={<ListChecks className="h-12 w-12" />}
          title="No records match these filters"
          description="Adjust your filters to broaden the results."
          actions={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                aria-label="Select all on this page"
                checked={pageRows.length > 0 && pageRows.every((record) => selected.has(record.id))}
                onCheckedChange={(checked) => togglePage(checked === true)}
              />
              <span>{filtered.length} of {records.length} records</span>
            </label>
            <p className="text-sm text-muted-foreground/90">Page {currentPage} of {pageCount}</p>
          </div>

          <div className="space-y-3" role="list">
            {pageRows.map((record) => (
              <ScreeningRecordCard
                key={record.id}
                record={record}
                criteria={criteria}
                selected={selected.has(record.id)}
                onSelectedChange={(checked) => toggleRow(record.id, checked)}
                onSave={handleSave}
                onCreateArticle={() => handleCreateArticle(record)}
                keptCopy={record.status === "duplicate" ? findKeptCopy(record, allRecords) : null}
                onShowKept={showKept}
                decisionArea={dual?.decisionArea(record)}
                statusBadge={dual?.statusBadge(record)}
              />
            ))}
          </div>

          <ListPagination page={currentPage} totalPages={pageCount} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}

      <DuplicatesDialog open={duplicatesOpen} groups={duplicateGroups} onOpenChange={setDuplicatesOpen} onApply={handleApplyDuplicates} />
      <ImportDialog open={importOpen} criteria={criteria} onOpenChange={setImportOpen} onImported={handleImported} />
    </div>
  );
};

export default Screening;
