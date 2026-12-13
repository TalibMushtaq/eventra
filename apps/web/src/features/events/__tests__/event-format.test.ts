import { describe, expect, it } from "vitest";
import {
  categoryArtwork,
  formatMinorUnits,
  formatPrice,
  isSoldOut,
} from "../event-format";

describe("event money formatting", () => {
  it("formats whole rupee amounts without decimals", () => {
    expect(formatMinorUnits("149900")).toBe("₹1,499");
    expect(formatMinorUnits(49_900n)).toBe("₹499");
    expect(formatPrice(89_900)).toBe("₹899");
  });

  it("keeps paise when the amount is not a whole rupee", () => {
    expect(formatMinorUnits("123456")).toBe("₹1,234.56");
    expect(formatMinorUnits("100005")).toBe("₹1,000.05");
  });

  it("keeps totals beyond the safe integer range exact", () => {
    expect(formatMinorUnits("90071992547409931")).toBe(
      "₹90,07,19,92,54,74,099.31",
    );
  });
});

describe("event artwork", () => {
  it("falls back to category art only when no cover is supplied", () => {
    expect(
      categoryArtwork(" Concert "),
    ).toBe("/images/catalog/live-concert.webp");
    expect(isSoldOut({ seatsAvailable: 0 })).toBe(true);
    expect(isSoldOut({ seatsAvailable: 1 })).toBe(false);
  });
});
