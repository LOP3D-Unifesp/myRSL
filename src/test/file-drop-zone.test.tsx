import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import FileDropZone from "@/components/FileDropZone";

describe("FileDropZone", () => {
  it("takes a dropped file only with an accepted extension", () => {
    const onFile = vi.fn();
    render(<FileDropZone accept=".md,.txt" inputLabel="File" onFile={onFile}>Choose file</FileDropZone>);
    const zone = screen.getByText("or drag the file here");
    fireEvent.drop(zone, { dataTransfer: { files: [new File(["x"], "a.pdf")] } });
    expect(onFile).not.toHaveBeenCalled();
    fireEvent.drop(zone, { dataTransfer: { files: [new File(["x"], "P01.MD")] } });
    expect(onFile).toHaveBeenCalledTimes(1);
  });
});
