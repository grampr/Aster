import { describe, expect, it } from "vitest";
import { dateDay, fromDay, mondayOf, timelineBar } from "./dates";

describe("channel Gantt timeline", () => {
  it("rejects invalid calendar dates and walks across leap days", () => {
    expect(dateDay("2025-02-29")).toBeNull();
    expect(dateDay("2026-1-01")).toBeNull();
    expect(fromDay(dateDay("2028-02-28")! + 1)).toBe("2028-02-29");
  });

  it("starts on Monday, including Sundays and year boundaries", () => {
    expect(fromDay(mondayOf(dateDay("2026-01-04")!))).toBe("2025-12-29");
    expect(fromDay(mondayOf(dateDay("2026-01-05")!))).toBe("2026-01-05");
  });

  it("clips tasks to the visible grid and includes both endpoints", () => {
    const first = dateDay("2026-03-02")!;
    expect(timelineBar("2026-03-01", "2026-03-03", first, 7)).toEqual({ column: 1, span: 2 });
    expect(timelineBar("2026-03-08", "2026-03-11", first, 7)).toEqual({ column: 7, span: 1 });
    expect(timelineBar("2026-03-04", "2026-03-04", first, 7)).toEqual({ column: 3, span: 1 });
    expect(timelineBar("2026-03-10", "2026-03-10", first, 7)).toBeNull();
    expect(timelineBar("2026-03-05", "2026-03-01", first, 7)).toBeNull();
  });
});
