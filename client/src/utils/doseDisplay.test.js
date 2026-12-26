import { describe, test, expect } from "vitest";
import { doseState, dueOverline, doseAmount } from "./doseDisplay";

const at = (hh, mm = 0) => hh * 60 + mm;

describe("doseState", () => {
  test("a logged dose is taken or skipped, whatever the time", () => {
    expect(doseState({ slot: "08:00", log: { status: "taken" } }, at(7))).toBe("taken");
    expect(doseState({ slot: "08:00", log: { status: "skipped" } }, at(23))).toBe("skipped");
  });
  test("later until its time, due for four hours, then missed (computed, never stored)", () => {
    const dose = { slot: "08:00", log: null };
    expect(doseState(dose, at(7, 59))).toBe("later");
    expect(doseState(dose, at(8))).toBe("due");
    expect(doseState(dose, at(11, 59))).toBe("due");
    expect(doseState(dose, at(12))).toBe("missed");
  });
  test("a dose with no set time is due all day and never missed", () => {
    expect(doseState({ slot: null, log: null }, at(0))).toBe("due");
    expect(doseState({ slot: null, log: null }, at(23, 59))).toBe("due");
  });
});

describe("dueOverline", () => {
  test("Due now for the first hour, Earlier today after it", () => {
    const dose = { slot: "14:00" };
    expect(dueOverline(dose, at(14))).toBe("Due now");
    expect(dueOverline(dose, at(15))).toBe("Due now");
    expect(dueOverline(dose, at(15, 1))).toBe("Earlier today");
    expect(dueOverline({ slot: null }, at(20))).toBe("Due now");
  });
});

describe("doseAmount", () => {
  test("the form's own word, singular and plural", () => {
    expect(doseAmount({ type: "pill", unitsPerDose: 1 })).toBe("1 pill");
    expect(doseAmount({ type: "drops", unitsPerDose: 2 })).toBe("2 drops");
    expect(doseAmount({ type: "patch", unitsPerDose: 2 })).toBe("2 patches");
    expect(doseAmount({ type: "gummy", unitsPerDose: 3 })).toBe("3 gummies");
    expect(doseAmount({ type: "topical" })).toBe("1 application");
    expect(doseAmount({ type: "something-new", unitsPerDose: 2 })).toBe("2 doses");
  });
});
