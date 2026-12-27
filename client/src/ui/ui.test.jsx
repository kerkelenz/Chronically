import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Button, SegmentedControl, OptionList, MetricTile, Sheet, ConfirmDialog, Chip, ListRow,
  Screen, LargeTitle, SectionHeading,
} from ".";
import { METRIC_LABELS } from "../utils/metricLabels";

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

  it("draws seven bars of fixed width, only today's in the metric colour", () => {
    render(<MetricTile metric="mood" value={4} week={[1, null, 3, 5, 2, 4, 4]} />);
    const bars = [...screen.getByTestId("metric-bars").children];
    expect(bars.map((b) => b.style.width)).toEqual(Array(7).fill("5px"));
    expect(bars.map((b) => b.style.height)).toEqual(["8px", "3px", "16px", "24px", "12px", "20px", "20px"]);
    expect(bars.map((b) => b.style.background)).toEqual([...Array(6).fill("var(--c-track)"), "var(--m-mood)"]);
    expect(bars.every((b) => b.style.flex === "")).toBe(true); // never stretched
  });

  it("no value: — and no bar in the metric colour", () => {
    render(<MetricTile metric="mood" value={null} week={[1, 2, 3, 4, 5, 2, null]} />);
    expect(screen.getByText("—")).toBeTruthy();
    const bars = [...screen.getByTestId("metric-bars").children];
    expect(bars).toHaveLength(7);
    expect(bars.every((b) => b.style.background === "var(--c-track)")).toBe(true);
    expect(bars[6].style.height).toBe("3px");
  });

  // jsdom has no layout: every word is given the width it has in San Francisco
  // at 20/700 (the longest is "Wonderfully"), in a tile 163 wide
  describe("the word and the bars share one row", () => {
    const LONG = { "Very Severe": 111, "Very Light": 94, Moderate: 89, Exhausted: 98, "Barely slept": 109, Wonderfully: 113 };
    let inner;
    beforeEach(() => {
      inner = 163 - 28;
      vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(() => inner);
      vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(function () { return LONG[this.textContent] ?? 60; });
    });
    afterEach(() => vi.restoreAllMocks());

    const every = Object.entries(METRIC_LABELS).flatMap(([m, l]) => Object.keys(l).map((v) => [l[v], m, Number(v)]));
    it.each(every)("%s (%s)", (label, metric, value) => {
      render(<MetricTile metric={metric} value={value} />);
      expect(screen.getByTestId("metric-value").style.flexWrap).toBe("nowrap");
      expect(screen.getByRole("img").style.minWidth).toBe("0px"); // or its grid column grows past the screen
      const word = screen.getByText(label);
      const drawn = ((LONG[label] ?? 60) * parseFloat(word.style.fontSize)) / 20;
      expect(drawn).toBeLessThanOrEqual(inner - 53 - 8);
      if (!LONG[label]) expect(word.style.fontSize).toBe("20px");
    });

    it("only a tile too narrow for the smallest size puts the bars below", () => {
      inner = 100;
      render(<MetricTile metric="sleep" value={5} />);
      expect(screen.getByTestId("metric-value").style.flexWrap).toBe("wrap");
      expect(screen.getByText("Wonderfully").style.fontSize).toBe("20px");
    });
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

describe("Screen wash", () => {
  it("with wash: the wash is a CSS background on the page, so nothing is added for assistive tech", () => {
    const { container } = render(<Screen wash><p>Body</p></Screen>);
    const page = container.firstElementChild;
    expect(page.getAttribute("data-wash")).toBe("true");
    expect(page.style.backgroundImage).toContain("var(--wash-veil)");
    expect(page.style.backgroundImage).toContain("var(--wash-stops)");
    expect(page.style.backgroundRepeat).toBe("no-repeat");
    // no extra element: the page holds only its main column
    expect(page.children).toHaveLength(1);
    expect(page.firstElementChild.tagName).toBe("MAIN");
  });

  it("without wash: no wash styles at all", () => {
    const { container } = render(<Screen><p>Body</p></Screen>);
    const page = container.firstElementChild;
    expect(page.getAttribute("data-wash")).toBeNull();
    expect(page.style.backgroundImage).toBe("");
    expect(page.style.backgroundColor).toBe("var(--c-bg)");
  });
});

describe("text that sits on the background", () => {
  it("a LargeTitle overline uses onBg2", () => {
    render(<LargeTitle overline="Saturday, Dec 26" title="Today" />);
    expect(screen.getByText("Saturday, Dec 26").style.color).toBe("var(--c-onBg2)");
  });

  it("a SectionHeading action uses onBgLink", () => {
    render(<SectionHeading title="Latest" action="Trends" onAction={() => {}} />);
    expect(screen.getByRole("button", { name: "Trends" }).style.color).toBe("var(--c-onBgLink)");
  });

  it("a text Button with tone=\"onBackground\" uses onBgLink; without it, accent", () => {
    render(<><Button kind="text" tone="onBackground" label="Skip" /><Button kind="text" label="Close" /></>);
    expect(screen.getByRole("button", { name: "Skip" }).style.color).toBe("var(--c-onBgLink)");
    expect(screen.getByRole("button", { name: "Close" }).style.color).toBe("var(--c-accent)");
  });
});
