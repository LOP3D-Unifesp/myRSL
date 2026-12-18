import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CalibrationConsensus from "@/components/screening/CalibrationConsensus";

describe("CalibrationConsensus", () => {
  it("saves the agreed answer with its note and closes the form", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(<CalibrationConsensus criteria={[]} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Add consensus" }));
    fireEvent.click(screen.getByRole("button", { name: "Include" }));
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Rule agreed for this case" } });
    fireEvent.click(screen.getByRole("button", { name: "Save consensus" }));

    expect(onSave).toHaveBeenCalledWith({ decision: "include", criterionCode: null, pediatricLevel: null, note: "Rule agreed for this case" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save consensus" })).not.toBeInTheDocument());
  });
});
