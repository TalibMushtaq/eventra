import { describe, expect, it } from "vitest";
import { POSTGRES_INTEGER_MAX } from "@app/contracts";
import {
  fromLocalDateTimeInput,
  isPreviewableImageUrl,
  minorToRupees,
  rupeesToMinor,
  toLocalDateTimeInput,
} from "../event-form-utils";

describe("rupeesToMinor", () => {
  it.each([
    ["1250.50", 125_050],
    ["1250.5", 125_050],
    ["650", 65_000],
    ["0", 0],
    ["0.05", 5],
    ["0.5", 50],
    [" 1250.50 ", 125_050],
  ])("converts %j to %d paise exactly", (value, expected) => {
    expect(rupeesToMinor(value)).toEqual({ minor: expected });
  });

  it("accepts the largest price PostgreSQL can store", () => {
    const maximumRupees = minorToRupees(POSTGRES_INTEGER_MAX);

    expect(rupeesToMinor(maximumRupees)).toEqual({
      minor: POSTGRES_INTEGER_MAX,
    });
  });

  it.each(["", "   ", "-1", "-0.01", "12.345", "1,250", "12.", ".5", "abc"])(
    "rejects %j",
    (value) => {
      const result = rupeesToMinor(value);

      expect("error" in result).toBe(true);
      expect(result).not.toHaveProperty("minor");
    },
  );

  it("rejects a price above the integer range", () => {
    const result = rupeesToMinor("21474836.48");

    expect("error" in result).toBe(true);
    expect(result).not.toHaveProperty("minor");
  });
});

describe("minorToRupees", () => {
  it.each([
    [125_050, "1250.50"],
    [65_000, "650"],
    [0, "0"],
    [5, "0.05"],
    [50, "0.50"],
    [100, "1"],
  ])("formats %d paise as %j", (minor, expected) => {
    expect(minorToRupees(minor)).toBe(expected);
  });

  it("round-trips every value through the price input", () => {
    for (const minor of [0, 5, 50, 100, 999, 125_050, POSTGRES_INTEGER_MAX]) {
      expect(rupeesToMinor(minorToRupees(minor))).toEqual({ minor });
    }
  });
});

describe("isPreviewableImageUrl", () => {
  it.each([
    "/images/catalog/live-concert.webp",
    "https://cdn.example.com/cover.webp",
    "http://example.com/cover.webp",
  ])("accepts %j", (value) => {
    expect(isPreviewableImageUrl(value)).toBe(true);
  });

  it.each([
    "",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "//example.com/cover.webp",
    "/images/../secret.webp",
    "/images/./cover.webp",
    "https://user:pass@example.com/cover.webp",
    "https://example.com/back\\slash.webp",
  ])("rejects %j", (value) => {
    expect(isPreviewableImageUrl(value)).toBe(false);
  });
});

describe("local date-time conversion", () => {
  it("round-trips a datetime-local value through an ISO instant", () => {
    const local = "2026-12-19T20:00";
    const iso = fromLocalDateTimeInput(local);

    expect(iso).not.toBe("");
    expect(iso.endsWith("Z")).toBe(true);
    expect(toLocalDateTimeInput(iso)).toBe(local);
  });

  it("preserves the instant when shown with an explicit offset", () => {
    const iso = "2026-12-19T20:00:00.000+05:30";

    expect(fromLocalDateTimeInput(toLocalDateTimeInput(iso))).toBe(
      new Date(iso).toISOString(),
    );
  });

  it("sorts a local value into the same instant the browser would create", () => {
    expect(fromLocalDateTimeInput("2027-02-14T19:30")).toBe(
      new Date(2027, 1, 14, 19, 30, 0, 0).toISOString(),
    );
  });

  it.each(["", "   ", "2026-12-19", "2026-12-19T20:00:00", "not-a-date"])(
    "returns an empty instant for the invalid local value %j",
    (value) => {
      expect(fromLocalDateTimeInput(value)).toBe("");
    },
  );

  it("rejects a calendar date that would roll over", () => {
    expect(fromLocalDateTimeInput("2026-02-30T10:00")).toBe("");
  });

  it("returns an empty local value for an invalid instant", () => {
    expect(toLocalDateTimeInput("not-a-date")).toBe("");
  });
});
