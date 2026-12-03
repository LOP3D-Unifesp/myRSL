import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
};

// First, last, the current page and its neighbours; gaps become an ellipsis.
export function pageWindow(page: number, totalPages: number): Array<number | "gap-left" | "gap-right"> {
  const wanted = new Set([1, totalPages, page - 1, page, page + 1]);
  const pages = Array.from(wanted).filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const result: Array<number | "gap-left" | "gap-right"> = [];
  pages.forEach((n, index) => {
    const previous = pages[index - 1];
    if (previous !== undefined && n - previous > 1) result.push(previous === 1 ? "gap-left" : "gap-right");
    result.push(n);
  });
  return result;
}

const ListPagination = ({ page, totalPages, totalItems, pageSize, onPageChange }: Props) => {
  if (totalItems === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        Showing {from}-{to} of {totalItems}
      </p>
      <nav className="flex flex-wrap items-center gap-2" aria-label="Pagination">
        <Button variant="outline" disabled={page <= 1} onClick={() => onPageChange(1)} aria-label="Go to first page">
          <ChevronsLeft className="h-4 w-4 sm:mr-1" />
          <span className="hidden sm:inline">First</span>
        </Button>
        <Button variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Go to previous page">
          <ChevronLeft className="h-4 w-4 sm:mr-1" />
          <span className="hidden sm:inline">Prev</span>
        </Button>
        {pageWindow(page, totalPages).map((item) =>
          typeof item === "number" ? (
            <Button
              key={item}
              variant={item === page ? "default" : "outline"}
              className="min-w-10 px-3"
              onClick={() => onPageChange(item)}
              aria-label={`Go to page ${item}`}
              aria-current={item === page ? "page" : undefined}
            >
              {item}
            </Button>
          ) : (
            <span key={item} className="px-1 text-muted-foreground" aria-hidden="true">…</span>
          ),
        )}
        <Button variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Go to next page">
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4 sm:ml-1" />
        </Button>
        <Button variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(totalPages)} aria-label="Go to last page">
          <span className="hidden sm:inline">Last</span>
          <ChevronsRight className="h-4 w-4 sm:ml-1" />
        </Button>
      </nav>
    </div>
  );
};

export default ListPagination;
