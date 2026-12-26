import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, SegmentedControl, OptionList, MetricTile, Sheet, ConfirmDialog, Chip, ListRow } from ".";

describe("Button", () => {
  it("busy disables it and changes its label", () => {
    const onPress = vi.fn();
    const { rerender } = render(<Button label="Save" busyLabel="Saving…" onPress={onPress} />);
    const idle = screen.getByRole("button", { name: "Save" });
    expect(idle.disabled).toBe(false);

    rerender(<Button label="Save" busyLabel="Saving…" busy onPress={onPress} />);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    const busy = screen.getByRole("button", { name: "Saving…" });
    expect(busy.disabled).toBe(true);
    expect(busy.getAttribute("aria-busy")).toBe("true");
  });

  it("a busy button can't be pressed", async () => {
    const onPress = vi.fn();
    render(<Button label="Save" busyLabel="Saving…" busy onPress={onPress} />);
    await userEvent.click(screen.getByRole("button", { name: "Saving…" }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

const RANGES = [{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }];
function Segments() {
  const [value, setValue] = useState("week");
  return <SegmentedControl label="Range" options={RANGES} value={value} onChange={setValue} />;
}

describe("SegmentedControl", () => {
  const pressed = (name) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

  it("reports the pressed segment and changes on click", async () => {
    render(<Segments />);
    expect(screen.getByRole("group", { name: "Range" })).toBeTruthy();
    expect(["Week", "Month", "Year"].map(pressed)).toEqual(["true", "false", "false"]);
    await userEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(["Week", "Month", "Year"].map(pressed)).toEqual(["false", "true", "false"]);
  });

  it("arrow keys move the selection and the focus", async () => {
    render(<Segments />);
    screen.getByRole("button", { name: "Week" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(pressed("Month")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Month" }));
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(pressed("Year")).toBe("true"); // wraps round
  });
});

const ANSWERS = [
  { value: 1, label: "Very Severe", level: 1 },
  { value: 2, label: "Severe", level: 2 },
  { value: 3, label: "Moderate", level: 3 },
];
function Answers() {
  const [value, setValue] = useState(null);
  return <OptionList label="How is your pain?" options={ANSWERS} value={value} onChange={setValue} />;
}

describe("OptionList", () => {
  it("checks one radio at a time", async () => {
    render(<Answers />);
    expect(screen.getByRole("group", { name: "How is your pain?" })).toBeTruthy();
    const radio = (name) => screen.getByRole("radio", { name });
    expect(ANSWERS.map((a) => radio(a.label).checked)).toEqual([false, false, false]);

    await userEvent.click(screen.getByText("Severe"));
    expect(ANSWERS.map((a) => radio(a.label).checked)).toEqual([false, true, false]);

    await userEvent.click(radio("Moderate"));
    expect(ANSWERS.map((a) => radio(a.label).checked)).toEqual([false, false, true]);
    expect(screen.getAllByRole("radio").filter((r) => r.checked)).toHaveLength(1);
  });
});

describe("MetricTile", () => {
  it("renders — for an absent value, never 0", () => {
    const { container } = render(<MetricTile metric="appetite" value={null} week={[3, null, 0, 2, 4, null, null]} />);
    expect(screen.getByText("—")).toBeTruthy();
    expect(container.textContent).not.toMatch(/\b0\b/);
    expect(screen.getByRole("img", { name: "Appetite today: not logged" })).toBeTruthy();
  });

  it("names today's value in words, on the 5 = best scale", () => {
    render(<MetricTile metric="pain" value={1} week={[1, 2, 3, 4, 5, 2, 1]} />);
    expect(screen.getByRole("img", { name: "Pain today: Very Severe" })).toBeTruthy();
  });
});

function SheetHarness({ onCancel = () => {}, onSave = () => {} }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Edit note</button>
      <Sheet
        visible={open}
        title="Sample sheet"
        onCancel={() => { onCancel(); setOpen(false); }}
        onSave={onSave}
      >
        <input aria-label="Note" />
      </Sheet>
    </>
  );
}

describe("Sheet", () => {
  it("is a modal dialog labelled by its title", async () => {
    render(<SheetHarness />);
    await userEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const dialog = screen.getByRole("dialog", { name: "Sample sheet" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
  });

  it("traps focus inside", async () => {
    render(<SheetHarness />);
    await userEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const dialog = screen.getByRole("dialog", { name: "Sample sheet" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await userEvent.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes on Escape and returns focus to the opener", async () => {
    const onCancel = vi.fn();
    render(<SheetHarness onCancel={onCancel} />);
    const opener = screen.getByRole("button", { name: "Edit note" });
    await userEvent.click(opener);
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("a press on the scrim cancels; a press inside the dialog doesn't", async () => {
    const onCancel = vi.fn();
    render(<SheetHarness onCancel={onCancel} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const dialog = screen.getByRole("dialog", { name: "Sample sheet" });
    await userEvent.click(screen.getByRole("textbox", { name: "Note" }));
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(dialog.parentElement);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows an error as an alert", () => {
    render(<Sheet visible title="Sample sheet" error="That didn't save." onCancel={() => {}} onSave={() => {}} />);
    expect(screen.getByRole("alert").textContent).toBe("That didn't save.");
  });
});

describe("ConfirmDialog", () => {
  it("confirm and cancel call the right handler", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog visible title="Remove this?" message="Sample message." confirmLabel="Remove" destructive
        onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(screen.getByRole("alertdialog", { name: "Remove this?" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("Chip as a toggle", () => {
  function Toggle() {
    const [on, setOn] = useState(false);
    return <Chip label="Fatigue" selected={on} onPress={() => setOn((v) => !v)} />;
  }
  it("is a button that reports whether it is selected", async () => {
    render(<Toggle />);
    const chip = screen.getByRole("button", { name: "Fatigue" });
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(chip);
    expect(screen.getByRole("button", { name: "Fatigue" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("without onPress it is a plain tag, as before", () => {
    render(<Chip label="Sample tag" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Sample tag")).toBeTruthy();
  });
});

describe("ListRow", () => {
  it("disabled: not pressable, exposed as disabled, label in ink2", async () => {
    const onPress = vi.fn();
    render(<ListRow label="Doctor report" value="Preparing…" onPress={onPress} disabled first />);
    const row = screen.getByRole("button", { name: /Doctor report/ });
    expect(row.disabled).toBe(true);
    await userEvent.click(row);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByText("Doctor report").style.color).toBe("var(--c-ink2)");
  });

  it("an enabled row presses and keeps its label in ink", async () => {
    const onPress = vi.fn();
    render(<ListRow label="History" onPress={onPress} first />);
    await userEvent.click(screen.getByRole("button", { name: "History" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText("History").style.color).toBe("var(--c-ink)");
  });

  it("a labelled row with nothing to press is one element with that name", () => {
    render(<ListRow label="Energy" value="3.7 vs 2.8" accessibilityLabel="Energy averaged 3.7" first />);
    const group = screen.getByRole("group", { name: "Energy averaged 3.7" });
    expect(group.firstElementChild.getAttribute("aria-hidden")).toBe("true");
  });
});
