import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ListPagination, { pageWindow } from "@/components/layout/ListPagination";

describe("pageWindow", () => {
  it("shows every page when there are few", () => {
    expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
  });
  it("adds ellipsis around the current page", () => {
    expect(pageWindow(10, 20)).toEqual([1, "gap-left", 9, 10, 11, "gap-right", 20]);
    expect(pageWindow(1, 20)).toEqual([1, 2, "gap-right", 20]);
    expect(pageWindow(20, 20)).toEqual([1, "gap-left", 19, 20]);
  });
});

describe("ListPagination", () => {
  it("jumps to first and last pages and shows the item range", () => {
    const onPageChange = vi.fn();
    render(<ListPagination page={5} totalPages={12} totalItems={290} pageSize={25} onPageChange={onPageChange} />);
    expect(screen.getByText("Showing 101-125 of 290")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to first page" }));
    fireEvent.click(screen.getByRole("button", { name: "Go to last page" }));
    fireEvent.click(screen.getByRole("button", { name: "Go to page 6" }));
    expect(onPageChange.mock.calls.map((c) => c[0])).toEqual([1, 12, 6]);
  });

  it("disables first/previous on the first page", () => {
    render(<ListPagination page={1} totalPages={3} totalItems={60} pageSize={25} onPageChange={() => undefined} />);
    expect(screen.getByRole("button", { name: "Go to first page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Go to previous page" })).toBeDisabled();
  });
});
