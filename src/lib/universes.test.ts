import { describe, expect, it } from "vitest";

import { stocksForUniverse } from "@/lib/universes";

const memberships = {
  nifty50: ["A", "B"],
  sensex: ["B", "C"],
  both: ["A", "B", "C"],
};

const stocks = [
  { symbol: "A", score: 1 },
  { symbol: "B", score: 2 },
  { symbol: "B", score: 3 },
  { symbol: "C", score: 4 },
];

describe("dashboard stock universes", () => {
  it("shows only Nifty 50 members when selected", () => {
    expect(stocksForUniverse(stocks, "nifty50", memberships).map((stock) => stock.symbol)).toEqual([
      "A",
      "B",
    ]);
  });

  it("shows only Sensex members when selected", () => {
    expect(stocksForUniverse(stocks, "sensex", memberships).map((stock) => stock.symbol)).toEqual([
      "B",
      "C",
    ]);
  });

  it("keeps shared constituents once in the combined view", () => {
    expect(stocksForUniverse(stocks, "both", memberships).map((stock) => stock.symbol)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });
});