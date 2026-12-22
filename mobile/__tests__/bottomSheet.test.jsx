import { useState } from "react";
import { Text } from "react-native";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import BottomSheet from "../components/BottomSheet";
import BottomSheetJs from "../components/BottomSheetJs";
import ConfirmDialog from "../components/ConfirmDialog";
import { overlayCount } from "../lib/overlayStack";
import { useHeldSheet } from "../lib/useHeldSheet";
import { revealOffset } from "../lib/sheetScroll";

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

function Host({ onClose, start = true }) {
  const [open, setOpen] = useState(start);
  return (
    <>
      <Text onPress={() => setOpen(true)}>open</Text>
      <Text onPress={() => setOpen(false)}>shut</Text>
      <BottomSheet
        visible={open}
        onClose={() => { onClose?.(); setOpen(false); }}
        header={<Text>Title</Text>}
        footer={<Text>Save</Text>}
      >
        <Text>Body</Text>
      </BottomSheet>
    </>
  );
}

describe("BottomSheet", () => {
  it("shows header, body and footer once presented", async () => {
    render(<Host />);
    await screen.findByText("Body");
    screen.getByText("Title");
    screen.getByText("Save");
  });

  it("closing it from the screen doesn't report a close the person didn't make", async () => {
    const onClose = jest.fn();
    render(<Host onClose={onClose} />);
    await screen.findByText("Body");
    fireEvent.press(screen.getByText("shut"));
    await waitFor(() => expect(screen.queryByText("Body")).toBeNull());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("a swipe down calls onClose once, and the sheet can be opened again", async () => {
    const onClose = jest.fn();
    render(<Host onClose={onClose} />);
    await screen.findByText("Body");
    await act(async () => { await TrueSheet.last.dragDown(); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Body")).toBeNull();
    fireEvent.press(screen.getByText("open"));
    await screen.findByText("Body");
  });

  it("opening then closing straight away ends closed", async () => {
    render(<Host start={false} />);
    fireEvent.press(screen.getByText("open"));
    fireEvent.press(screen.getByText("shut"));
    await settle();
    await settle();
    expect(screen.queryByText("Body")).toBeNull();
    expect(overlayCount()).toBe(0);
  });

  it("tells the screen when the phone couldn't present it", async () => {
    const onClose = jest.fn();
    const real = TrueSheet.prototype.setState;
    TrueSheet.prototype.setState = () => { throw new Error("no presenter"); };
    try {
      render(<Host onClose={onClose} />);
      await settle();
    } finally {
      TrueSheet.prototype.setState = real;
    }
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("counts as an overlay until it has gone", async () => {
    render(<Host />);
    await screen.findByText("Body");
    expect(overlayCount()).toBe(1);
    await act(async () => { await TrueSheet.last.dragDown(); });
    expect(overlayCount()).toBe(0);
  });
});

it("the Expo Go sheet takes the same slots, dialog included", () => {
  render(
    <BottomSheetJs
      visible
      onClose={() => {}}
      header={<Text>Title</Text>}
      footer={<Text>Save</Text>}
      dialog={<ConfirmDialog visible title="Sure?" onCancel={() => {}} onConfirm={() => {}} />}
    >
      <Text>Body</Text>
    </BottomSheetJs>,
  );
  ["Title", "Body", "Save", "Sure?"].forEach((t) => screen.getByText(t));
});

describe("revealOffset", () => {
  const at = (o) => revealOffset({ y: 0, height: 40, offset: 0, viewport: 300, ...o });
  it("leaves a visible field alone", () => expect(at({ y: 100 })).toBeNull());
  it("scrolls down to one behind the keyboard", () => expect(at({ y: 400 })).toBe(156));
  it("scrolls back up to one above", () => expect(at({ y: 100, offset: 200 })).toBe(84));
  it("shows the end of a field taller than the space", () => expect(at({ y: 0, height: 500 })).toBe(216));
  it("does nothing before layout", () => expect(at({ y: 400, viewport: 0 })).toBeNull());
});

it("a sheet dismissed while still opening can be opened again", async () => {
  render(<Host start={false} />);
  await settle();
  fireEvent.press(screen.getByText("open"));
  await screen.findByText("Body");
  fireEvent.press(screen.getByText("shut"));
  await settle();
  // what Android does: present() is left hanging, then the dismissal arrives
  const node = TrueSheet.last;
  node.present.mockImplementationOnce(() => new Promise(() => {}));
  fireEvent.press(screen.getByText("open"));
  await settle();
  await act(async () => { await node.dragDown(); });
  fireEvent.press(screen.getByText("open"));
  await screen.findByText("Body");
});

it("useHeldSheet keeps the last value while closing, and a new key per opening", () => {
  const { result, rerender } = renderHook(({ v }) => useHeldSheet(v), { initialProps: { v: null } });
  expect(result.current).toEqual({ value: null, key: 0, visible: false });
  rerender({ v: "start" });
  expect(result.current).toEqual({ value: "start", key: 1, visible: true });
  rerender({ v: null });
  expect(result.current).toEqual({ value: "start", key: 1, visible: false });
  rerender({ v: "start" });
  expect(result.current).toEqual({ value: "start", key: 2, visible: true });
});
