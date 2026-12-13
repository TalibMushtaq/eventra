import { describe, expect, it } from "vitest";
import {
  CATEGORY_OPTIONS,
  EMPTY_DRAFT,
  buildDiscoveryParams,
  parseDiscoveryParams,
  type DiscoveryDraft,
} from "../discovery-filters";

// Local midnight of a calendar day, which is what the API receives. Tests use
// the same constructor so the assertion holds in any machine timezone.
function localMidnight(year: number, month: number, day: number): string {
  const instant = new Date(2000, 0, 1);
  instant.setFullYear(year, month - 1, day);
  instant.setHours(0, 0, 0, 0);

  return instant.toISOString();
}

const fullDraft: DiscoveryDraft = {
  name: "Jazz",
  venue: "Blue Room",
  category: "Concert",
  from: "2026-07-10",
  to: "2026-07-12",
  minPrice: "250.5",
  maxPrice: "1500",
};

describe("discovery filter defaults", () => {
  it("offers the shared category list and an empty draft", () => {
    expect(CATEGORY_OPTIONS).toEqual([
      "Concert",
      "Theatre",
      "Art",
      "Market",
      "Sport",
      "Conference",
    ]);
    expect(EMPTY_DRAFT).toEqual({
      name: "",
      venue: "",
      category: "",
      from: "",
      to: "",
      minPrice: "",
      maxPrice: "",
    });
  });

  it("omits blank fields instead of sending empty filters", () => {
    const parsed = parseDiscoveryParams(new URLSearchParams());
    expect(parsed.query).toEqual({});
    expect(parsed.errors).toEqual({});

    const built = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      name: "   ",
      venue: "",
      category: "  ",
    });
    expect(built.query).toEqual({});
    expect(built.params.toString()).toBe("");
    expect(built.errors).toEqual({});
  });
});

describe("discovery filter dates", () => {
  it("converts calendar dates to an inclusive from and an exclusive to", () => {
    const { query, errors } = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      from: "2026-07-10",
      to: "2026-07-12",
    });

    expect(errors).toEqual({});
    expect(query.from).toBe(localMidnight(2026, 7, 10));
    // The calendar end date is inclusive for the user, so the API bound is
    // local midnight of the following day.
    expect(query.to).toBe(localMidnight(2026, 7, 13));
  });

  it("rolls the exclusive end date across a year boundary", () => {
    const { query } = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      to: "2026-12-31",
    });

    expect(query.to).toBe(localMidnight(2027, 1, 1));
  });

  it("keeps calendar dates in the URL and parses them back", () => {
    const { params } = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      from: "2026-07-10",
      to: "2026-07-12",
    });

    expect(params.get("from")).toBe("2026-07-10");
    expect(params.get("to")).toBe("2026-07-12");

    const parsed = parseDiscoveryParams(params);
    expect(parsed.query.from).toBe(localMidnight(2026, 7, 10));
    expect(parsed.query.to).toBe(localMidnight(2026, 7, 13));
  });

  it("rejects an end date that is not after the start date", () => {
    const inverted = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      from: "2026-07-12",
      to: "2026-07-10",
    });

    expect(inverted.errors.to).toBeTruthy();
    expect(inverted.query.from).toBeUndefined();
    expect(inverted.query.to).toBeUndefined();

    const sameDay = parseDiscoveryParams(
      new URLSearchParams("from=2026-07-10&to=2026-07-10"),
    );
    expect(sameDay.errors.to).toBeTruthy();
    expect(sameDay.query).toEqual({});
  });

  it("rejects dates that are not real calendar days", () => {
    const parsed = parseDiscoveryParams(
      new URLSearchParams("from=2026-02-31&to=2026-03-05"),
    );

    expect(parsed.errors.from).toBeTruthy();
    expect(parsed.query.from).toBeUndefined();
    // The valid end of the range still applies on its own.
    expect(parsed.query.to).toBe(localMidnight(2026, 3, 6));
  });
});

describe("discovery filter prices", () => {
  it("converts rupee input to integer paise", () => {
    const { query, params, errors } = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      minPrice: "250.5",
      maxPrice: "1500",
    });

    expect(errors).toEqual({});
    expect(query.minPriceMinor).toBe(25_050);
    expect(query.maxPriceMinor).toBe(150_000);
    expect(params.get("minPriceMinor")).toBe("25050");
    expect(params.get("maxPriceMinor")).toBe("150000");
  });

  it("converts stored paise back to rupee form values", () => {
    const parsed = parseDiscoveryParams(
      new URLSearchParams("minPriceMinor=25050&maxPriceMinor=150000"),
    );

    expect(parsed.draft.minPrice).toBe("250.5");
    expect(parsed.draft.maxPrice).toBe("1500");
    expect(parsed.query.minPriceMinor).toBe(25_050);
    expect(parsed.query.maxPriceMinor).toBe(150_000);
  });

  it("rejects a minimum above the maximum", () => {
    const { errors, query } = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      minPrice: "2000",
      maxPrice: "500",
    });

    expect(errors.maxPrice).toBeTruthy();
    expect(query.minPriceMinor).toBeUndefined();
    expect(query.maxPriceMinor).toBeUndefined();
  });

  it("rejects negative and non-numeric prices", () => {
    const negative = buildDiscoveryParams({
      ...EMPTY_DRAFT,
      minPrice: "-5",
    });
    expect(negative.errors.minPrice).toBeTruthy();
    expect(negative.query.minPriceMinor).toBeUndefined();

    const parsed = parseDiscoveryParams(
      new URLSearchParams("minPriceMinor=-100"),
    );
    expect(parsed.errors.minPrice).toBeTruthy();
    expect(parsed.query.minPriceMinor).toBeUndefined();

    const malformed = parseDiscoveryParams(
      new URLSearchParams("maxPriceMinor=12.5"),
    );
    expect(malformed.errors.maxPrice).toBeTruthy();
    expect(malformed.query.maxPriceMinor).toBeUndefined();
  });
});

describe("discovery filter round trip", () => {
  it("rebuilds the same draft and query from a built URL", () => {
    const built = buildDiscoveryParams(fullDraft);

    expect(built.errors).toEqual({});
    expect(built.params.toString()).toBe(
      "name=Jazz&venue=Blue+Room&category=Concert&from=2026-07-10&to=2026-07-12&minPriceMinor=25050&maxPriceMinor=150000",
    );

    const parsed = parseDiscoveryParams(built.params);

    expect(parsed.draft).toEqual(fullDraft);
    expect(parsed.query).toEqual(built.query);
    expect(parsed.errors).toEqual({});
  });

  it("keeps the human-readable category casing from the URL", () => {
    const parsed = parseDiscoveryParams(
      new URLSearchParams("category=Concert"),
    );

    expect(parsed.draft.category).toBe("Concert");
    expect(parsed.query.category).toBe("Concert");
  });
});
